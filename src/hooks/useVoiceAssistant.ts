import { useCallback, useEffect, useRef, useState } from 'react';
import { streamSpeech, transcribeAudio } from '../services/api';
import type { AppSettings, CharacterConfig } from '../types';

export interface UseVoiceAssistantOptions {
  character: CharacterConfig;
  autoSpeak: boolean;
  voiceEngine: AppSettings['voiceEngine'];
  muted: boolean;
  lang: string;
  sensitivity: number;
  onFinalTranscript: (transcript: string) => void;
  onAudioCaptured?: (audioBase64: string, mimeType: string) => Promise<boolean>;
}

const PCM_SAMPLE_RATE = 24000;

function pickRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

function pcmBase64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const byteLen = binary.length;
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sampleCount = Math.floor(byteLen / 2);
  const float32 = new Float32Array(sampleCount);
  const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

function prepareSpokenText(rawText: string): string {
  return rawText
    .replace(/https?:\/\/\S+/g, 'link')
    .replace(/[`*_#>]/g, ' ')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitIntoClearSentences(text: string): string[] {
  const sentences = text.match(/[^.!?]+[.!?]*/g) || [text];
  const chunks: string[] = [];
  let current = '';
  for (const s of sentences) {
    const trimmed = s.trim();
    if (!trimmed) continue;
    if ((current + ' ' + trimmed).trim().length <= 160) {
      current = (current + ' ' + trimmed).trim();
    } else {
      if (current) chunks.push(current);
      current = trimmed;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function pickBestBrowserVoice(
  voices: SpeechSynthesisVoice[],
  preferredName: string,
): SpeechSynthesisVoice | undefined {
  if (preferredName) {
    const exact = voices.find((v) => v.name === preferredName);
    if (exact) return exact;
  }
  const scored = [...voices].sort((a, b) => {
    const score = (v: SpeechSynthesisVoice) => {
      let s = 0;
      if (v.lang.toLowerCase().startsWith('en')) s += 20;
      if (/natural|online|neural/i.test(v.name)) s += 35;
      if (
        /aria|jenny|ava|emma|samantha|google us english|google uk english female/i.test(
          v.name,
        )
      ) {
        s += 25;
      }
      if (/zira|hazel|susan/i.test(v.name)) s += 10;
      if (!v.localService) s += 8;
      return s;
    };
    return score(b) - score(a);
  });
  return scored[0];
}

export function useVoiceAssistant(options: UseVoiceAssistantOptions) {
  const {
    character,
    autoSpeak,
    voiceEngine,
    muted,
    lang,
    sensitivity,
    onFinalTranscript,
    onAudioCaptured,
  } = options;

  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>(
    [],
  );
  const [audioLevel, setAudioLevel] = useState(0);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number>(0);
  const maxTimerRef = useRef<number>(0);
  const cancelledRef = useRef(false);

  const speakSeqRef = useRef(0);
  const playCtxRef = useRef<AudioContext | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const ttsAbortRef = useRef<AbortController | null>(null);
  const playRafRef = useRef<number>(0);

  const onFinalRef = useRef(onFinalTranscript);
  onFinalRef.current = onFinalTranscript;
  const onAudioCapturedRef = useRef(onAudioCaptured);
  onAudioCapturedRef.current = onAudioCaptured;

  const ttsSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (!ttsSupported) return;
    const loadVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        setAvailableVoices(voices);
      }
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [ttsSupported]);

  const cleanupMedia = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (maxTimerRef.current) {
      window.clearTimeout(maxTimerRef.current);
      maxTimerRef.current = 0;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    setAudioLevel(0);
  }, []);

  const cleanupPlayback = useCallback(() => {
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (playRafRef.current) {
      cancelAnimationFrame(playRafRef.current);
      playRafRef.current = 0;
    }
    for (const src of activeSourcesRef.current) {
      try {
        src.onended = null;
        src.stop();
      } catch {
        // Ignore already stopped
      }
    }
    activeSourcesRef.current.clear();

    if (playCtxRef.current) {
      playCtxRef.current.close().catch(() => {});
      playCtxRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const stopListening = useCallback(
    (discard = false) => {
      cancelledRef.current = discard;
      if (
        recorderRef.current &&
        recorderRef.current.state !== 'inactive'
      ) {
        try {
          recorderRef.current.stop();
        } catch {
          cleanupMedia();
        }
      } else {
        cleanupMedia();
      }
      setIsListening(false);
      if (discard) {
        setInterimText('');
      }
    },
    [cleanupMedia],
  );

  const stopSpeaking = useCallback(() => {
    speakSeqRef.current += 1;
    cleanupPlayback();
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [cleanupPlayback, ttsSupported]);

  const speakWithBrowserFallback = useCallback(
    (cleanText: string, seq: number) => {
      if (!ttsSupported) {
        setIsSpeaking(false);
        return;
      }
      window.speechSynthesis.cancel();

      const chunks = splitIntoClearSentences(cleanText);
      if (chunks.length === 0) {
        setIsSpeaking(false);
        return;
      }

      const chosen = pickBestBrowserVoice(availableVoices, character.voiceName);
      setIsSpeaking(true);

      let index = 0;
      const speakNext = () => {
        if (speakSeqRef.current !== seq) return;
        if (index >= chunks.length) {
          setIsSpeaking(false);
          return;
        }
        const utterance = new SpeechSynthesisUtterance(chunks[index]);
        utterance.volume = 1.0;
        utterance.rate = Math.min(1.08, Math.max(0.75, character.speechRate || 0.92));
        utterance.pitch = 1.0;
        utterance.lang = lang;
        if (chosen) utterance.voice = chosen;

        utterance.onend = () => {
          index += 1;
          speakNext();
        };
        utterance.onerror = () => {
          setIsSpeaking(false);
        };
        window.speechSynthesis.speak(utterance);
      };

      speakNext();
    },
    [ttsSupported, availableVoices, character.voiceName, character.speechRate, lang],
  );

  const speak = useCallback(
    async (rawText: string, force = false) => {
      if (mutedRef.current && !force) return;
      if (!autoSpeak && !force) return;

      const cleanText = prepareSpokenText(rawText);
      if (!cleanText) return;

      stopSpeaking();
      const mySeq = speakSeqRef.current;

      if (voiceEngine === 'instant-browser') {
        speakWithBrowserFallback(cleanText, mySeq);
        return;
      }

      let playedAnyChunk = false;

      try {
        setIsSpeaking(true);
        const rate = character.speechRate || 0.88;
        const paceHint =
          rate <= 0.88
            ? 'slowly, softly, warmly, and clearly'
            : 'calmly, warmly, and clearly';

        const controller = new AbortController();
        ttsAbortRef.current = controller;

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const ctx = new AudioCtx({ sampleRate: PCM_SAMPLE_RATE });
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        if (speakSeqRef.current !== mySeq) {
          ctx.close().catch(() => {});
          return;
        }
        playCtxRef.current = ctx;

        const highpass = ctx.createBiquadFilter();
        highpass.type = 'highpass';
        highpass.frequency.value = 85;

        const gain = ctx.createGain();
        gain.gain.value = character.voiceBoost !== false ? 1.2 : 1.0;

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.72;

        highpass.connect(gain);
        gain.connect(analyser);
        analyser.connect(ctx.destination);

        const timeData = new Uint8Array(analyser.fftSize);
        const meter = () => {
          if (speakSeqRef.current !== mySeq) return;
          analyser.getByteTimeDomainData(timeData);
          let sumSq = 0;
          for (let i = 0; i < timeData.length; i++) {
            const norm = (timeData[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / timeData.length);
          setAudioLevel(Math.min(1, rms * 4.5));
          playRafRef.current = requestAnimationFrame(meter);
        };
        playRafRef.current = requestAnimationFrame(meter);

        let nextPlayTime = ctx.currentTime + 0.03;
        let streamDone = false;

        await streamSpeech({
          text: cleanText,
          voiceName: character.ttsVoice || 'Kore',
          style: paceHint,
          signal: controller.signal,
          onPcmChunk: (pcmBase64) => {
            if (speakSeqRef.current !== mySeq) return;
            const samples = pcmBase64ToFloat32(pcmBase64);
            if (samples.length === 0) return;

            const audioBuffer = ctx.createBuffer(1, samples.length, PCM_SAMPLE_RATE);
            audioBuffer.copyToChannel(new Float32Array(samples), 0);

            const source = ctx.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(highpass);

            const startAt = Math.max(ctx.currentTime + 0.015, nextPlayTime);
            nextPlayTime = startAt + audioBuffer.duration;

            activeSourcesRef.current.add(source);
            source.onended = () => {
              activeSourcesRef.current.delete(source);
              if (
                speakSeqRef.current === mySeq &&
                streamDone &&
                activeSourcesRef.current.size === 0
              ) {
                cleanupPlayback();
                setIsSpeaking(false);
              }
            };

            playedAnyChunk = true;
            source.start(startAt);
          },
        });

        streamDone = true;
        if (speakSeqRef.current === mySeq && activeSourcesRef.current.size === 0) {
          cleanupPlayback();
          setIsSpeaking(false);
        }
      } catch {
        if (speakSeqRef.current !== mySeq) return;
        cleanupPlayback();
        if (!playedAnyChunk) {
          speakWithBrowserFallback(cleanText, mySeq);
        } else {
          setIsSpeaking(false);
        }
      }
    },
    [
      autoSpeak,
      voiceEngine,
      character.speechRate,
      character.ttsVoice,
      character.voiceBoost,
      stopSpeaking,
      cleanupPlayback,
      speakWithBrowserFallback,
    ],
  );

  const startListening = useCallback(
    async (ignoreMuted = false) => {
      if (mutedRef.current && !ignoreMuted) {
        setVoiceError('Microphone is muted. Unmute first to speak.');
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setVoiceError(
          'Microphone capture requires a secure HTTPS/localhost browser context.',
        );
        return;
      }

      stopSpeaking();
      setVoiceError(null);
      cancelledRef.current = false;

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        streamRef.current = stream;

        const mimeType = pickRecorderMimeType();
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);

        chunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            chunksRef.current.push(ev.data);
          }
        };

        recorder.onstop = async () => {
          const chunks = chunksRef.current;
          const usedMime = recorder.mimeType || mimeType || 'audio/webm';
          recorderRef.current = null;
          cleanupMedia();
          setIsListening(false);

          if (cancelledRef.current || chunks.length === 0) {
            setInterimText('');
            return;
          }

          const blob = new Blob(chunks, { type: usedMime });
          if (blob.size < 600) {
            setInterimText('');
            setVoiceError(
              'No audio captured. Speak clearly, then tap Speak again to send.',
            );
            return;
          }

          try {
            const base64 = await blobToBase64(blob);
            if (onAudioCapturedRef.current) {
              setInterimText('Responding...');
              const ok = await onAudioCapturedRef.current(base64, usedMime);
              setInterimText('');
              if (!ok) {
                setVoiceError(
                  'No clear speech detected. Please speak closer to your microphone.',
                );
              }
            } else {
              setIsTranscribing(true);
              setInterimText('Transcribing speech...');
              const transcript = await transcribeAudio(base64, usedMime);
              setInterimText('');
              if (!transcript) {
                setVoiceError(
                  'No clear speech detected. Please speak closer to your microphone.',
                );
                return;
              }
              onFinalRef.current(transcript);
            }
          } catch (err: unknown) {
            setInterimText('');
            setVoiceError(
              err instanceof Error ? err.message : 'Voice processing failed.',
            );
          } finally {
            setIsTranscribing(false);
          }
        };

        recorderRef.current = recorder;

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);
        analyserRef.current = analyser;

        const timeData = new Uint8Array(analyser.fftSize);
        let heardSpeech = false;
        let silenceStartedAt = 0;
        const startedAt = performance.now();

        const monitor = () => {
          if (!analyserRef.current || !recorderRef.current) return;
          analyserRef.current.getByteTimeDomainData(timeData);

          let sumSq = 0;
          for (let i = 0; i < timeData.length; i++) {
            const norm = (timeData[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / timeData.length);
          const level = Math.min(1, rms * 5.2 * sensitivity);
          setAudioLevel(level);

          const now = performance.now();
          if (rms > 0.016) {
            heardSpeech = true;
            silenceStartedAt = 0;
          } else if (heardSpeech && now - startedAt > 500) {
            if (silenceStartedAt === 0) {
              silenceStartedAt = now;
            } else if (now - silenceStartedAt > 480) {
              stopListening(false);
              return;
            }
          }

          rafRef.current = requestAnimationFrame(monitor);
        };

        recorder.start(150);
        setIsListening(true);
        setInterimText('Listening — speak now');
        rafRef.current = requestAnimationFrame(monitor);

        maxTimerRef.current = window.setTimeout(() => {
          stopListening(false);
        }, 18000);
      } catch (err: unknown) {
        cleanupMedia();
        setIsListening(false);
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setVoiceError(
            'Microphone permission is blocked. Allow microphone access in your browser bar or open the app in a new tab.',
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setVoiceError(
            'No microphone device found. Check your Windows sound input settings.',
          );
        } else if (name === 'NotReadableError') {
          setVoiceError(
            'Your microphone is currently in use by another application.',
          );
        } else {
          setVoiceError(
            err instanceof Error
              ? `Could not access microphone: ${err.message}`
              : 'Could not access microphone.',
          );
        }
      }
    },
    [sensitivity, stopSpeaking, cleanupMedia, stopListening],
  );

  useEffect(() => {
    if (muted) {
      stopListening(true);
      stopSpeaking();
    }
  }, [muted, stopListening, stopSpeaking]);

  useEffect(() => {
    return () => {
      stopListening(true);
      stopSpeaking();
    };
  }, [stopListening, stopSpeaking]);

  return {
    isListening,
    isTranscribing,
    isSpeaking,
    interimText,
    voiceError,
    clearVoiceError: () => setVoiceError(null),
    audioLevel,
    availableVoices,
    ttsSupported,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
  };
}
