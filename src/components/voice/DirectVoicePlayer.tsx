// এই ফাইলটি কোনো ফাইল ডাউনলোড না করেই সরাসরি অ্যাপের ভেতরে (Web Audio API + data URI ফলব্যাকসহ) ভয়েস অডিও শোনার জন্য কাস্টম প্লেয়ার।
import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, RotateCcw, Square, Volume2 } from 'lucide-react';
import type { LangMode } from '../../types/madrasa';

interface DirectVoicePlayerProps {
  /** Raw WAV audio as base64 (without data: prefix). */
  audioBase64: string;
  mimeType?: string;
  label?: string;
  downloadName?: string;
  autoPlayKey?: number | string;
  compact?: boolean;
  lang: LangMode;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

let sharedAudioCtx: AudioContext | null = null;
function getAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function DirectVoicePlayer({
  audioBase64,
  mimeType = 'audio/wav',
  label,
  downloadName = 'voice_trial.wav',
  autoPlayKey,
  compact = false,
  lang,
}: DirectVoicePlayerProps) {
  const bn = lang === 'bn';
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playError, setPlayError] = useState('');
  const [readyMode, setReadyMode] = useState<'webaudio' | 'htmlaudio' | 'loading'>('loading');

  const decodedBufferRef = useRef<AudioBuffer | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const startCtxTimeRef = useRef(0);
  const offsetRef = useRef(0);
  const usingHtmlFallbackRef = useRef(false);
  const lastAutoKeyRef = useRef<number | string | undefined>(undefined);

  const dataUri = `data:${mimeType};base64,${audioBase64}`;

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const stopPlayback = useCallback(
    (resetToStart = true) => {
      stopRaf();
      if (sourceRef.current) {
        try {
          sourceRef.current.onended = null;
          sourceRef.current.stop();
          sourceRef.current.disconnect();
        } catch {
          // ignore already-stopped node
        }
        sourceRef.current = null;
      }
      if (htmlAudioRef.current) {
        try {
          htmlAudioRef.current.pause();
          if (resetToStart) htmlAudioRef.current.currentTime = 0;
        } catch {
          // ignore
        }
      }
      if (resetToStart) {
        offsetRef.current = 0;
        setCurrentTime(0);
      }
      setIsPlaying(false);
    },
    [stopRaf]
  );

  // Decode WAV directly in memory via Web Audio API so playback works inside iframes & Android WebView without downloading.
  useEffect(() => {
    let cancelled = false;
    stopPlayback(true);
    decodedBufferRef.current = null;
    usingHtmlFallbackRef.current = false;
    setPlayError('');
    setReadyMode('loading');

    const ctx = getAudioContext();
    if (!ctx) {
      usingHtmlFallbackRef.current = true;
      setReadyMode('htmlaudio');
      return () => {
        cancelled = true;
      };
    }

    try {
      const copy = base64ToArrayBuffer(audioBase64);
      ctx
        .decodeAudioData(copy)
        .then((audioBuf) => {
          if (cancelled) return;
          decodedBufferRef.current = audioBuf;
          setDuration(audioBuf.duration || 0);
          usingHtmlFallbackRef.current = false;
          setReadyMode('webaudio');
        })
        .catch(() => {
          if (cancelled) return;
          usingHtmlFallbackRef.current = true;
          setReadyMode('htmlaudio');
        });
    } catch {
      usingHtmlFallbackRef.current = true;
      setReadyMode('htmlaudio');
    }

    return () => {
      cancelled = true;
      stopPlayback(true);
    };
  }, [audioBase64, stopPlayback]);

  const startWebAudioFrom = useCallback(
    async (startSec: number) => {
      const ctx = getAudioContext();
      const buf = decodedBufferRef.current;
      if (!ctx || !buf) return false;
      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        stopPlayback(false);
        const clamped = Math.max(0, Math.min(startSec, buf.duration || 0));
        offsetRef.current = clamped;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        startCtxTimeRef.current = ctx.currentTime - clamped;
        src.onended = () => {
          if (sourceRef.current !== src) return;
          stopRaf();
          sourceRef.current = null;
          offsetRef.current = 0;
          setCurrentTime(0);
          setIsPlaying(false);
        };
        sourceRef.current = src;
        src.start(0, clamped);
        setIsPlaying(true);
        setPlayError('');

        const tick = () => {
          if (!sourceRef.current) return;
          const elapsed = Math.max(0, Math.min(ctx.currentTime - startCtxTimeRef.current, buf.duration));
          setCurrentTime(elapsed);
          offsetRef.current = elapsed;
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
        return true;
      } catch {
        return false;
      }
    },
    [stopPlayback, stopRaf]
  );

  const handlePlayPause = useCallback(async () => {
    setPlayError('');
    if (isPlaying) {
      if (usingHtmlFallbackRef.current && htmlAudioRef.current) {
        htmlAudioRef.current.pause();
        setIsPlaying(false);
      } else {
        const ctx = getAudioContext();
        const elapsed =
          ctx && decodedBufferRef.current
            ? Math.max(0, Math.min(ctx.currentTime - startCtxTimeRef.current, decodedBufferRef.current.duration))
            : offsetRef.current;
        offsetRef.current = elapsed;
        stopPlayback(false);
        setCurrentTime(elapsed);
      }
      return;
    }

    if (!usingHtmlFallbackRef.current && decodedBufferRef.current) {
      const ok = await startWebAudioFrom(offsetRef.current);
      if (ok) return;
      usingHtmlFallbackRef.current = true;
      setReadyMode('htmlaudio');
    }

    // Fallback: inline data URI HTMLAudioElement (never relies on downloadable blob URL).
    const el = htmlAudioRef.current;
    if (el) {
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        setPlayError(
          bn
            ? 'ব্রাউজার অটো-প্লে আটকেছে — উপরের Play বোতামে আবার চাপ দিন।'
            : 'Playback blocked — tap Play again.'
        );
      }
    }
  }, [isPlaying, startWebAudioFrom, stopPlayback, bn]);

  // Auto-play directly when a new clip is generated in-app.
  useEffect(() => {
    if (autoPlayKey === undefined || autoPlayKey === lastAutoKeyRef.current) return;
    if (readyMode === 'loading') return;
    lastAutoKeyRef.current = autoPlayKey;
    void handlePlayPause();
  }, [autoPlayKey, readyMode, handlePlayPause]);

  const handleSeek = (ratio: number) => {
    const safeRatio = Math.max(0, Math.min(1, ratio));
    const target = safeRatio * (duration || 0);
    offsetRef.current = target;
    setCurrentTime(target);
    if (usingHtmlFallbackRef.current && htmlAudioRef.current && duration > 0) {
      htmlAudioRef.current.currentTime = target;
    } else if (isPlaying && decodedBufferRef.current) {
      void startWebAudioFrom(target);
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      className={`rounded-lg border border-emerald-200 bg-emerald-50/70 ${
        compact ? 'px-2.5 py-2' : 'p-3'
      }`}
    >
      {/* Hidden inline data-URI fallback element for restricted browsers */}
      <audio
        ref={htmlAudioRef}
        src={dataUri}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (!decodedBufferRef.current && Number.isFinite(el.duration)) {
            setDuration(el.duration);
          }
        }}
        onTimeUpdate={(e) => {
          if (usingHtmlFallbackRef.current) {
            setCurrentTime(e.currentTarget.currentTime);
          }
        }}
        onEnded={() => {
          if (usingHtmlFallbackRef.current) {
            setIsPlaying(false);
            setCurrentTime(0);
            offsetRef.current = 0;
          }
        }}
        className="hidden"
      />

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handlePlayPause()}
          disabled={readyMode === 'loading'}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#136F46] text-white transition hover:bg-[#0f5a38] disabled:opacity-60"
          title={isPlaying ? (bn ? 'বিরতি' : 'Pause') : bn ? 'সরাসরি শুনুন' : 'Listen Now'}
          aria-label={isPlaying ? (bn ? 'বিরতি' : 'Pause') : bn ? 'সরাসরি শুনুন' : 'Listen Now'}
        >
          {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
        </button>

        <div className="min-w-[140px] flex-1">
          {!compact && label && (
            <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-900">
              <Volume2 className="h-3.5 w-3.5 text-[#136F46]" />
              <span className="truncate">{label}</span>
            </div>
          )}
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={0}
              max={1000}
              step={1}
              value={Math.round(progressPct * 10)}
              onChange={(e) => handleSeek(Number(e.target.value) / 1000)}
              className="h-1.5 flex-1 cursor-pointer accent-[#136F46]"
              aria-label={bn ? 'অডিও সময় পরিবর্তন' : 'Seek audio'}
            />
            <span className="shrink-0 font-mono text-[11px] tabular-nums text-emerald-900">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              offsetRef.current = 0;
              setCurrentTime(0);
              if (usingHtmlFallbackRef.current && htmlAudioRef.current) {
                htmlAudioRef.current.currentTime = 0;
                void htmlAudioRef.current.play();
                setIsPlaying(true);
              } else {
                void startWebAudioFrom(0);
              }
            }}
            className="rounded border border-emerald-300 bg-white p-1.5 text-emerald-800 hover:bg-emerald-100"
            title={bn ? 'শুরু থেকে আবার শুনুন' : 'Replay'}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => stopPlayback(true)}
            className="rounded border border-emerald-300 bg-white p-1.5 text-emerald-800 hover:bg-emerald-100"
            title={bn ? 'বন্ধ করুন' : 'Stop'}
          >
            <Square className="h-3 w-3" />
          </button>
          <a
            href={dataUri}
            download={downloadName}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
            title={bn ? 'পরবর্তীতে ডাউনলোড (.WAV)' : 'Download later (.WAV)'}
          >
            <Download className="h-3 w-3" />
            {!compact && <span>{bn ? 'ডাউনলোড' : 'Save'}</span>}
          </a>
        </div>
      </div>

      {playError && <p className="mt-1.5 text-[11px] text-amber-800">{playError}</p>}
    </div>
  );
}
