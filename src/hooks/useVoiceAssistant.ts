import { useCallback, useEffect, useRef, useState } from 'react';
import { transcribeAudio } from '../services/api';
import type { CharacterConfig } from '../types';

export interface UseVoiceAssistantOptions {
  character: CharacterConfig;
  autoSpeak: boolean;
  muted: boolean;
  lang: string;
  sensitivity: number;
  onFinalTranscript: (transcript: string) => void;
}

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

export function useVoiceAssistant(options: UseVoiceAssistantOptions) {
  const { character, autoSpeak, muted, lang, sensitivity, onFinalTranscript } =
    options;

  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>(
    [],
  );
  const [audioLevel, setAudioLevel] = useState(0);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number>(0);
  const maxTimerRef = useRef<number>(0);
  const cancelledRef = useRef(false);

  const onFinalRef = useRef(onFinalTranscript);
  onFinalRef.current = onFinalTranscript;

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
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [ttsSupported]);

  const speak = useCallback(
    (rawText: string, force = false) => {
      if (!ttsSupported) return;
      if (muted && !force) return;
      if (!autoSpeak && !force) return;

      const cleanText = rawText
        .replace(/[`*_#>-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!cleanText) return;

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.rate = character.speechRate;
      utterance.pitch = character.speechPitch;
      utterance.lang = lang;

      if (availableVoices.length > 0) {
        const chosen =
          availableVoices.find((v) => v.name === character.voiceName) ||
          availableVoices.find(
            (v) =>
              v.lang.startsWith('en') &&
              /female|aria|jenny|samantha|zira|google us english|natural/i.test(
                v.name,
              ),
          ) ||
          availableVoices.find((v) => v.lang.startsWith('en')) ||
          availableVoices[0];
        if (chosen) utterance.voice = chosen;
      }

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      window.speechSynthesis.speak(utterance);
    },
    [
      ttsSupported,
      muted,
      autoSpeak,
      character.speechRate,
      character.speechPitch,
      character.voiceName,
      lang,
      availableVoices,
    ],
  );

  const startListening = useCallback(async () => {
    if (muted) {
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
        if (blob.size < 800) {
          setInterimText('');
          setVoiceError('No audio captured. Hold or speak clearly, then tap the mic to send.');
          return;
        }

        try {
          setIsTranscribing(true);
          setInterimText('Transcribing your voice...');
          const base64 = await blobToBase64(blob);
          const transcript = await transcribeAudio(base64, usedMime);
          setInterimText('');
          if (!transcript) {
            setVoiceError('Could not hear clear speech. Please try speaking closer to your mic.');
            return;
          }
          onFinalRef.current(transcript);
        } catch (err: unknown) {
          setInterimText('');
          setVoiceError(
            err instanceof Error ? err.message : 'Voice transcription failed.',
          );
        } finally {
          setIsTranscribing(false);
        }
      };

      recorderRef.current = recorder;

      // Setup Web Audio Analyser for live waveform & silence auto-send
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
      analyser.smoothingTimeConstant = 0.75;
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
        if (rms > 0.022) {
          heardSpeech = true;
          silenceStartedAt = 0;
        } else if (heardSpeech && now - startedAt > 1200) {
          if (silenceStartedAt === 0) {
            silenceStartedAt = now;
          } else if (now - silenceStartedAt > 1550) {
            // Auto-send after 1.55s of pause following speech
            stopListening(false);
            return;
          }
        }

        rafRef.current = requestAnimationFrame(monitor);
      };

      recorder.start(250);
      setIsListening(true);
      setInterimText('Listening... Speak now (tap mic to send)');
      rafRef.current = requestAnimationFrame(monitor);

      // Safety cap at 25 seconds per voice turn
      maxTimerRef.current = window.setTimeout(() => {
        stopListening(false);
      }, 25000);
    } catch (err: unknown) {
      cleanupMedia();
      setIsListening(false);
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setVoiceError(
          'Microphone permission is blocked. Click the lock/mic icon in your browser address bar to allow microphone access (or open the app in a new tab).',
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setVoiceError(
          'No microphone device found on this computer. Check your Windows sound input settings.',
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
  }, [muted, sensitivity, stopSpeaking, cleanupMedia, stopListening]);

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
