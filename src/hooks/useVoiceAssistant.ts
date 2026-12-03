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

interface SpeechStreamState {
  seq: number;
  queue: string[];
  ended: boolean;
  draining: boolean;
  useBrowser: boolean;
  browserInitialized: boolean;
  ctx: AudioContext | null;
  highpass: BiquadFilterNode | null;
  nextPlayTime: number;
  playedAnyHd: boolean;
  pendingDecodes: number;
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

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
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
    .replace(/[`*_#>|]/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, ' ')
    .replace(/(?:^|\n)\s*[-*•]\s+/g, '. ')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
}

function detectTextLanguage(text: string, preferredLang: string): string {
  if (/[\u0679\u0688\u0691\u06BA\u06D2\u06C1\u06BE\u06AF\u0686\u067E\u0698\u06A9]/.test(text)) {
    return 'ur-PK';
  }
  if (/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text)) {
    if (
      preferredLang.toLowerCase().startsWith('ur') ||
      /(?:^|\s)(?:میں|آپ|تم|ہم|وہ|یہ|ہے|ہیں|ہوں|تھا|تھی|کا|کی|کے|کو|سے|اور|نووا|کیسے|کیا|شکریہ|جی|نہیں|ہاں|بات|اردو)(?=\s|[.!?,۔؟]|$)/.test(
        text,
      )
    ) {
      return 'ur-PK';
    }
    return preferredLang.toLowerCase().startsWith('pa') ? 'pa-PK' : 'ar-SA';
  }
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
  if (/[\u0A00-\u0A7F]/.test(text)) return 'pa-IN';
  if (/[\u3040-\u30FF]/.test(text)) return 'ja-JP';
  if (/[\uAC00-\uD7AF]/.test(text)) return 'ko-KR';
  if (/[\u4E00-\u9FFF]/.test(text)) return 'zh-CN';
  if (/[\u0400-\u04FF]/.test(text)) return 'ru-RU';

  if (preferredLang && preferredLang !== 'auto') {
    return preferredLang;
  }
  return 'en-US';
}

function hasBrowserVoiceForLang(
  voices: SpeechSynthesisVoice[],
  targetLang: string,
): boolean {
  const base = targetLang.toLowerCase().split('-')[0];
  return voices.some((v) => v.lang.toLowerCase().startsWith(base));
}

function splitTextIntoSegments(text: string, maxLen: number): string[] {
  const rawSentences = text.match(/[^.!?۔؟।。？！]+[.!?۔؟।。？！]*/g) || [text];
  const pieces: string[] = [];

  for (const raw of rawSentences) {
    const s = raw.trim();
    if (!s) continue;
    if (s.length <= maxLen) {
      pieces.push(s);
      continue;
    }
    const subParts = s.split(/(?<=[,;،:])\s+/);
    let buf = '';
    for (const part of subParts) {
      if ((buf + ' ' + part).trim().length <= maxLen) {
        buf = (buf + ' ' + part).trim();
      } else {
        if (buf) pieces.push(buf);
        if (part.length <= maxLen) {
          buf = part;
        } else {
          const words = part.split(/\s+/);
          buf = '';
          for (const w of words) {
            if ((buf + ' ' + w).trim().length <= maxLen) {
              buf = (buf + ' ' + w).trim();
            } else {
              if (buf) pieces.push(buf);
              buf = w;
            }
          }
        }
      }
    }
    if (buf) pieces.push(buf);
  }

  const segments: string[] = [];
  let current = '';
  for (const p of pieces) {
    if ((current + ' ' + p).trim().length <= maxLen) {
      current = (current + ' ' + p).trim();
    } else {
      if (current) segments.push(current);
      current = p;
    }
  }
  if (current) segments.push(current);
  return segments;
}

function pickBestBrowserVoice(
  voices: SpeechSynthesisVoice[],
  preferredName: string,
  targetLang: string,
): SpeechSynthesisVoice | undefined {
  const targetLower = targetLang.toLowerCase();
  const baseLang = targetLower.split('-')[0];

  if (preferredName) {
    const exact = voices.find((v) => v.name === preferredName);
    if (exact && exact.lang.toLowerCase().startsWith(baseLang)) {
      return exact;
    }
  }

  const matchingVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(baseLang),
  );
  const pool = matchingVoices.length > 0 ? matchingVoices : voices;

  const scored = [...pool].sort((a, b) => {
    const score = (v: SpeechSynthesisVoice) => {
      let s = 0;
      const vLang = v.lang.toLowerCase();
      if (vLang === targetLower) s += 45;
      else if (vLang.startsWith(baseLang)) s += 35;
      if (/natural|online|neural/i.test(v.name)) s += 35;
      if (
        /uzma|aria|jenny|ava|emma|samantha|swara|salma|google/i.test(v.name)
      ) {
        s += 25;
      }
      if (/female|zira|hazel|susan/i.test(v.name)) s += 10;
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
  const [isPreparingSpeech, setIsPreparingSpeech] = useState(false);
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
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number>(0);
  const maxTimerRef = useRef<number>(0);
  const cancelledRef = useRef(false);

  const speakSeqRef = useRef(0);
  const speechStreamRef = useRef<SpeechStreamState | null>(null);
  const playCtxRef = useRef<AudioContext | null>(null);
  const highpassRef = useRef<BiquadFilterNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const analyserRefPlay = useRef<AnalyserNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const ttsAbortRef = useRef<AbortController | null>(null);
  const playRafRef = useRef<number>(0);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const synthKeepAliveRef = useRef<number>(0);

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

  const stopTurnMonitors = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (maxTimerRef.current) {
      window.clearTimeout(maxTimerRef.current);
      maxTimerRef.current = 0;
    }
  }, []);

  const cleanupMicPipeline = useCallback(() => {
    stopTurnMonitors();
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore
      }
      sourceNodeRef.current = null;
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
  }, [stopTurnMonitors]);

  const clearSynthTimers = useCallback(() => {
    if (synthKeepAliveRef.current) {
      window.clearInterval(synthKeepAliveRef.current);
      synthKeepAliveRef.current = 0;
    }
    utteranceRef.current = null;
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
        src.disconnect();
      } catch {
        // Ignore already stopped
      }
    }
    activeSourcesRef.current.clear();

    try {
      highpassRef.current?.disconnect();
    } catch {
      // Ignore
    }
    try {
      gainRef.current?.disconnect();
    } catch {
      // Ignore
    }
    try {
      analyserRefPlay.current?.disconnect();
    } catch {
      // Ignore
    }
    highpassRef.current = null;
    gainRef.current = null;
    analyserRefPlay.current = null;

    clearSynthTimers();
    setAudioLevel(0);
  }, [clearSynthTimers]);

  const stopListening = useCallback(
    (discard = false) => {
      cancelledRef.current = discard;
      stopTurnMonitors();
      if (
        recorderRef.current &&
        recorderRef.current.state !== 'inactive'
      ) {
        try {
          if (!discard) {
            recorderRef.current.requestData?.();
          }
          recorderRef.current.stop();
        } catch {
          cleanupMicPipeline();
        }
      } else {
        cleanupMicPipeline();
      }
      setIsListening(false);
      if (discard) {
        setInterimText('');
      }
    },
    [cleanupMicPipeline, stopTurnMonitors],
  );

  const stopSpeaking = useCallback(() => {
    speakSeqRef.current += 1;
    speechStreamRef.current = null;
    cleanupPlayback();
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    setIsPreparingSpeech(false);
    setIsSpeaking(false);
  }, [cleanupPlayback, ttsSupported]);

  const speakBrowserSentenceAsync = useCallback(
    (cleanText: string, seq: number, cancelFirst: boolean): Promise<void> => {
      return new Promise((resolve) => {
        if (!ttsSupported || speakSeqRef.current !== seq) {
          resolve();
          return;
        }
        clearSynthTimers();
        if (cancelFirst) {
          window.speechSynthesis.cancel();
        }

        const detectedLang = detectTextLanguage(cleanText, lang);
        const chunks = splitTextIntoSegments(cleanText, 105);
        if (chunks.length === 0) {
          resolve();
          return;
        }

        const liveVoices = window.speechSynthesis.getVoices();
        const voicePool =
          liveVoices.length > 0 ? liveVoices : availableVoices;
        if (!hasBrowserVoiceForLang(voicePool, detectedLang)) {
          setVoiceError(
            'Offline: no local voice is installed on Windows for this language.',
          );
          setIsPreparingSpeech(false);
          setIsSpeaking(false);
          setAudioLevel(0);
          resolve();
          return;
        }
        const chosen = pickBestBrowserVoice(
          voicePool,
          character.voiceName,
          detectedLang,
        );

        let cadencePhase = 0;
        let chunkStartedAt = Date.now();
        let sawSpeaking = false;
        let activeChunkIdx = 0;
        let advanceCurrentChunk: (() => void) | null = null;

        synthKeepAliveRef.current = window.setInterval(() => {
          if (speakSeqRef.current !== seq) {
            clearSynthTimers();
            resolve();
            return;
          }

          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
          if (window.speechSynthesis.speaking) {
            if (!sawSpeaking) {
              setIsPreparingSpeech(false);
              setIsSpeaking(true);
            }
            sawSpeaking = true;
            cadencePhase += 0.55;
            const syntheticLevel =
              0.28 +
              Math.abs(Math.sin(cadencePhase * 1.9)) * 0.36 +
              Math.abs(Math.cos(cadencePhase * 3.1)) * 0.18;
            setAudioLevel(Math.min(0.88, syntheticLevel));
          } else {
            setAudioLevel(0);
            if (
              advanceCurrentChunk &&
              !window.speechSynthesis.pending &&
              ((sawSpeaking && Date.now() - chunkStartedAt > 450) ||
                Date.now() - chunkStartedAt >
                  Math.max(7000, (chunks[activeChunkIdx]?.length || 40) * 165))
            ) {
              advanceCurrentChunk();
            }
          }
        }, 80);

        let index = 0;
        const speakNext = () => {
          if (speakSeqRef.current !== seq) {
            clearSynthTimers();
            resolve();
            return;
          }
          if (index >= chunks.length) {
            clearSynthTimers();
            setAudioLevel(0);
            resolve();
            return;
          }

          const currentText = chunks[index];
          activeChunkIdx = index;
          chunkStartedAt = Date.now();
          sawSpeaking = false;

          const utterance = new SpeechSynthesisUtterance(currentText);
          utteranceRef.current = utterance;
          utterance.volume = 1.0;
          utterance.rate = Math.min(
            1.12,
            Math.max(0.72, character.speechRate || 0.88),
          );
          utterance.pitch = Math.min(
            1.15,
            Math.max(0.85, character.speechPitch || 1.0),
          );
          utterance.lang = chosen?.lang || detectedLang;
          if (chosen) utterance.voice = chosen;

          let settled = false;
          const finishChunk = () => {
            if (settled) return;
            settled = true;
            advanceCurrentChunk = null;
            if (speakSeqRef.current !== seq) {
              clearSynthTimers();
              resolve();
              return;
            }
            index += 1;
            window.setTimeout(speakNext, 30);
          };

          advanceCurrentChunk = finishChunk;

          utterance.onstart = () => {
            sawSpeaking = true;
            chunkStartedAt = Date.now();
            setIsPreparingSpeech(false);
            setIsSpeaking(true);
          };
          utterance.onend = finishChunk;
          utterance.onerror = (ev) => {
            if (ev.error === 'interrupted' || ev.error === 'canceled') {
              clearSynthTimers();
              resolve();
              return;
            }
            finishChunk();
          };
          window.speechSynthesis.speak(utterance);
        };

        if (cancelFirst) {
          window.setTimeout(() => {
            if (speakSeqRef.current === seq) {
              speakNext();
            } else {
              clearSynthTimers();
              resolve();
            }
          }, 80);
        } else {
          speakNext();
        }
      });
    },
    [
      ttsSupported,
      clearSynthTimers,
      availableVoices,
      character.voiceName,
      character.speechRate,
      character.speechPitch,
      lang,
    ],
  );

  const maybeFinalizeSpeechStream = useCallback(
    (state: SpeechStreamState) => {
      if (speakSeqRef.current !== state.seq) return;
      if (!state.ended || state.draining || state.queue.length > 0) return;
      if (state.pendingDecodes > 0 || activeSourcesRef.current.size > 0) return;

      speechStreamRef.current = null;
      cleanupPlayback();
      setIsPreparingSpeech(false);
      setIsSpeaking(false);
    },
    [cleanupPlayback],
  );

  const ensureHdPlaybackPipeline = useCallback(
    async (state: SpeechStreamState): Promise<boolean> => {
      if (state.ctx && state.highpass) {
        if (state.ctx.state === 'suspended') {
          await state.ctx.resume();
        }
        return true;
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return false;

      let ctx = playCtxRef.current;
      if (!ctx || ctx.state === 'closed') {
        ctx = new AudioCtx();
        playCtxRef.current = ctx;
      }
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (speakSeqRef.current !== state.seq) {
        return false;
      }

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

      highpassRef.current = highpass;
      gainRef.current = gain;
      analyserRefPlay.current = analyser;

      const timeData = new Uint8Array(analyser.fftSize);
      const meter = () => {
        if (speakSeqRef.current !== state.seq) return;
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

      state.ctx = ctx;
      state.highpass = highpass;
      state.nextPlayTime = ctx.currentTime + 0.025;
      return true;
    },
    [character.voiceBoost],
  );

  const drainSpeechQueue = useCallback(
    async (seq: number) => {
      const state = speechStreamRef.current;
      if (!state || state.seq !== seq || state.draining) return;

      state.draining = true;
      let isFirstHdDispatch = !state.playedAnyHd;
      try {
        while (speakSeqRef.current === seq && state.queue.length > 0) {
          if (state.useBrowser) {
            const sentence = state.queue.shift();
            if (!sentence) continue;
            const cancelFirst = !state.browserInitialized;
            state.browserInitialized = true;
            await speakBrowserSentenceAsync(sentence, seq, cancelFirst);
            continue;
          }

          if (!isFirstHdDispatch && !state.ended) {
            const deadline = Date.now() + 120;
            while (
              speakSeqRef.current === seq &&
              !state.ended &&
              state.queue.join(' ').length < 150 &&
              Date.now() < deadline
            ) {
              await new Promise((r) => setTimeout(r, 30));
            }
          }
          if (speakSeqRef.current !== seq || state.queue.length === 0) break;

          const wasFirst = isFirstHdDispatch;
          const batchedText = isFirstHdDispatch
            ? state.queue.shift() || ''
            : state.queue.splice(0).join(' ');
          isFirstHdDispatch = false;
          if (!batchedText.trim()) continue;

          const detectedLang = detectTextLanguage(batchedText, lang);
          const segments = wasFirst
            ? (() => {
                const rawSegs = splitTextIntoSegments(batchedText, 140);
                if (rawSegs.length <= 1) return rawSegs;
                const firstSeg = rawSegs[0];
                const restSegs = splitTextIntoSegments(
                  rawSegs.slice(1).join(' '),
                  320,
                );
                return [firstSeg, ...restSegs];
              })()
            : splitTextIntoSegments(batchedText, 320);
          let segIdx = 0;

          try {
            const ready = await ensureHdPlaybackPipeline(state);
            if (!ready || speakSeqRef.current !== seq || !state.ctx || !state.highpass) {
              return;
            }
            const ctx = state.ctx;
            const highpass = state.highpass;

            const scheduleAudioBuffer = (audioBuffer: AudioBuffer) => {
              if (speakSeqRef.current !== seq) return;
              const source = ctx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(highpass);

              const startAt = Math.max(ctx.currentTime + 0.015, state.nextPlayTime);
              state.nextPlayTime = startAt + audioBuffer.duration;

              activeSourcesRef.current.add(source);
              source.onended = () => {
                activeSourcesRef.current.delete(source);
                if (speechStreamRef.current?.seq === seq) {
                  maybeFinalizeSpeechStream(speechStreamRef.current);
                }
              };

              if (!state.playedAnyHd) {
                state.playedAnyHd = true;
                setIsPreparingSpeech(false);
                setIsSpeaking(true);
              }
              source.start(startAt);
            };

            let mp3DecodeChain = Promise.resolve();

            const rate = character.speechRate || 0.88;
            const paceHint =
              rate <= 0.9
                ? 'Speak in a softly romantic, alluring, velvety-warm, and deeply affectionate feminine companion voice with a gentle smile, unhurried intimate pacing, and crystal-clear pronunciation in the exact language of the text.'
                : 'Speak in a softly romantic, alluring, velvety-warm, and deeply affectionate feminine companion voice with a gentle smile, smooth melodic pacing, and crystal-clear pronunciation in the exact language of the text.';

            const controller = new AbortController();
            ttsAbortRef.current = controller;

            for (segIdx = 0; segIdx < segments.length; segIdx++) {
              if (speakSeqRef.current !== seq) return;

              await streamSpeech({
                text: segments[segIdx],
                voiceName: character.ttsVoice || 'Zephyr',
                ttsModel: character.ttsModel || 'gemini-3.8-flash-tts',
                style: paceHint,
                lang: detectedLang,
                signal: controller.signal,
                onPcmChunk: (pcmBase64) => {
                  if (speakSeqRef.current !== seq) return;
                  const samples = pcmBase64ToFloat32(pcmBase64);
                  if (samples.length === 0) return;

                  const audioBuffer = ctx.createBuffer(
                    1,
                    samples.length,
                    PCM_SAMPLE_RATE,
                  );
                  audioBuffer.copyToChannel(new Float32Array(samples), 0);
                  scheduleAudioBuffer(audioBuffer);
                },
                onMp3Chunk: (mp3Base64) => {
                  if (speakSeqRef.current !== seq) return;
                  state.pendingDecodes += 1;
                  mp3DecodeChain = mp3DecodeChain
                    .then(async () => {
                      if (speakSeqRef.current !== seq) return;
                      const buf = base64ToArrayBuffer(mp3Base64);
                      const decoded = await ctx.decodeAudioData(buf);
                      scheduleAudioBuffer(decoded);
                    })
                    .catch(() => {
                      // Skip malformed mp3 frame
                    })
                    .finally(() => {
                      state.pendingDecodes = Math.max(0, state.pendingDecodes - 1);
                      if (speechStreamRef.current?.seq === seq) {
                        maybeFinalizeSpeechStream(speechStreamRef.current);
                      }
                    });
                },
              });
            }

            await mp3DecodeChain;
          } catch {
            if (speakSeqRef.current !== seq) return;
            state.useBrowser = true;

            const remainingOfSentence = segments.slice(segIdx).join(' ');
            if (state.playedAnyHd && activeSourcesRef.current.size > 0) {
              await new Promise<void>((resolve) => {
                const wait = () => {
                  if (
                    speakSeqRef.current !== seq ||
                    activeSourcesRef.current.size === 0
                  ) {
                    resolve();
                  } else {
                    window.setTimeout(wait, 120);
                  }
                };
                wait();
              });
            }
            if (speakSeqRef.current !== seq) return;
            cleanupPlayback();
            state.ctx = null;
            state.highpass = null;
            state.browserInitialized = true;
            if (remainingOfSentence) {
              await speakBrowserSentenceAsync(remainingOfSentence, seq, true);
            }
          }
        }
      } finally {
        state.draining = false;
        maybeFinalizeSpeechStream(state);
      }
    },
    [
      character.speechRate,
      character.ttsModel,
      character.ttsVoice,
      cleanupPlayback,
      ensureHdPlaybackPipeline,
      lang,
      maybeFinalizeSpeechStream,
      speakBrowserSentenceAsync,
    ],
  );

  const startSpeechStream = useCallback(
    (force = false): number => {
      if (mutedRef.current && !force) return 0;
      if (!autoSpeak && !force) return 0;

      stopSpeaking();
      setVoiceError(null);
      const seq = speakSeqRef.current;
      const preferBrowser = voiceEngine === 'instant-browser';

      speechStreamRef.current = {
        seq,
        queue: [],
        ended: false,
        draining: false,
        useBrowser: preferBrowser,
        browserInitialized: false,
        ctx: null,
        highpass: null,
        nextPlayTime: 0,
        playedAnyHd: false,
        pendingDecodes: 0,
      };
      setIsPreparingSpeech(true);
      setIsSpeaking(false);
      return seq;
    },
    [autoSpeak, stopSpeaking, voiceEngine],
  );

  const enqueueSpeechSentence = useCallback(
    (rawText: string, seq: number) => {
      if (seq <= 0 || speakSeqRef.current !== seq) return;
      const state = speechStreamRef.current;
      if (!state || state.seq !== seq) return;

      const cleanText = prepareSpokenText(rawText);
      if (!cleanText) return;

      state.queue.push(cleanText);
      void drainSpeechQueue(seq);
    },
    [drainSpeechQueue],
  );

  const finishSpeechStream = useCallback(
    (seq: number) => {
      if (seq <= 0 || speakSeqRef.current !== seq) return;
      const state = speechStreamRef.current;
      if (!state || state.seq !== seq) return;

      state.ended = true;
      maybeFinalizeSpeechStream(state);
    },
    [maybeFinalizeSpeechStream],
  );

  const unlockAudio = useCallback(() => {
    try {
      if (ttsSupported) {
        window.speechSynthesis.resume();
      }
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        let ctx = playCtxRef.current;
        if (!ctx || ctx.state === 'closed') {
          ctx = new AudioCtx();
          playCtxRef.current = ctx;
        }
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
      }
    } catch {
      // Ignore
    }
  }, [ttsSupported]);

  const speak = useCallback(
    async (rawText: string, force = false) => {
      const cleanText = prepareSpokenText(rawText);
      if (!cleanText) return;

      unlockAudio();
      const seq = startSpeechStream(force);
      if (!seq) return;
      enqueueSpeechSentence(cleanText, seq);
      finishSpeechStream(seq);
    },
    [enqueueSpeechSentence, finishSpeechStream, startSpeechStream, unlockAudio],
  );

  const ensureMicPipeline = useCallback(async () => {
    const existingStream = streamRef.current;
    const hasLiveTrack =
      existingStream &&
      existingStream.getAudioTracks().some((t) => t.readyState === 'live');

    if (
      hasLiveTrack &&
      audioCtxRef.current &&
      audioCtxRef.current.state !== 'closed' &&
      analyserRef.current
    ) {
      if (audioCtxRef.current.state === 'suspended') {
        await audioCtxRef.current.resume();
      }
      return existingStream;
    }

    cleanupMicPipeline();

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    streamRef.current = stream;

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
    sourceNodeRef.current = source;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.72;
    source.connect(analyser);
    analyserRef.current = analyser;

    return stream;
  }, [cleanupMicPipeline]);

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
      if (
        recorderRef.current &&
        recorderRef.current.state !== 'inactive'
      ) {
        return;
      }

      stopTurnMonitors();
      stopSpeaking();
      setVoiceError(null);
      cancelledRef.current = false;

      try {
        const stream = await ensureMicPipeline();
        const analyser = analyserRef.current;
        if (!analyser) return;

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
          cleanupMicPipeline();
          setIsListening(false);

          if (cancelledRef.current || chunks.length === 0) {
            setInterimText('');
            return;
          }

          const blob = new Blob(chunks, { type: usedMime });
          if (blob.size < 350) {
            setInterimText('');
            setVoiceError(
              'No audio captured. Speak clearly, then tap Send Voice.',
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
                  'Could not catch clear words. Speak clearly or tap Send Voice right after speaking.',
                );
              }
            } else {
              setIsTranscribing(true);
              setInterimText('Transcribing speech...');
              const transcript = await transcribeAudio(base64, usedMime, lang);
              setInterimText('');
              if (!transcript) {
                setVoiceError(
                  'Could not catch clear words. Speak clearly or tap Send Voice right after speaking.',
                );
                return;
              }
              onFinalRef.current(transcript);
            }
          } catch (err: unknown) {
            setInterimText('');
            if (
              !(err instanceof DOMException && err.name === 'AbortError')
            ) {
              setVoiceError(
                err instanceof Error ? err.message : 'Voice processing failed.',
              );
            }
          } finally {
            setIsTranscribing(false);
          }
        };

        recorderRef.current = recorder;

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
          if (rms > 0.008) {
            heardSpeech = true;
            silenceStartedAt = 0;
          } else if (heardSpeech && now - startedAt > 900) {
            if (silenceStartedAt === 0) {
              silenceStartedAt = now;
            } else if (now - silenceStartedAt > 1450) {
              stopListening(false);
              return;
            }
          }

          rafRef.current = requestAnimationFrame(monitor);
        };

        recorder.start(100);
        setIsListening(true);
        setInterimText('Listening — speak your question clearly');
        rafRef.current = requestAnimationFrame(monitor);

        maxTimerRef.current = window.setTimeout(() => {
          stopListening(false);
        }, 30000);
      } catch (err: unknown) {
        cleanupMicPipeline();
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
    [
      sensitivity,
      stopTurnMonitors,
      stopSpeaking,
      ensureMicPipeline,
      cleanupMicPipeline,
      stopListening,
    ],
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
      cleanupMicPipeline();
      if (playCtxRef.current && playCtxRef.current.state !== 'closed') {
        playCtxRef.current.close().catch(() => {});
        playCtxRef.current = null;
      }
    };
  }, [cleanupMicPipeline, stopListening, stopSpeaking]);

  return {
    isListening,
    isTranscribing,
    isPreparingSpeech,
    isSpeaking,
    interimText,
    voiceError,
    clearVoiceError: () => setVoiceError(null),
    audioLevel,
    availableVoices,
    ttsSupported,
    unlockAudio,
    startListening,
    stopListening,
    speak,
    startSpeechStream,
    enqueueSpeechSentence,
    finishSpeechStream,
    stopSpeaking,
  };
}
