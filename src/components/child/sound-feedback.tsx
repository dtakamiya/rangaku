'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Button } from '@/components/ui/button';
import { SOUND_STORAGE_KEY, isMuted, serializeMuted } from '@/src/lib/preferences/sound';

type FeedbackKind = 'correct' | 'incorrect';

interface SoundContextValue {
  muted: boolean;
  setMuted: (next: boolean) => void;
  play: (kind: FeedbackKind) => void;
}

const SoundContext = createContext<SoundContextValue | null>(null);

interface ToneSpec {
  frequency: number;
  duration: number;
  offset: number;
}

const TONES: Record<FeedbackKind, ToneSpec[]> = {
  correct: [
    { frequency: 660, duration: 0.12, offset: 0 },
    { frequency: 880, duration: 0.18, offset: 0.1 },
  ],
  incorrect: [
    { frequency: 220, duration: 0.25, offset: 0 },
  ],
};

export function SoundProvider({ children }: { children: ReactNode }) {
  const [muted, setMutedState] = useState<boolean>(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(SOUND_STORAGE_KEY);
      if (stored !== null) {
        setMutedState(isMuted(stored));
      }
    } catch {
      // Storage unavailable; leave default (unmuted).
    }
  }, []);

  const setMuted = useCallback((next: boolean) => {
    setMutedState(next);
    try {
      window.localStorage.setItem(SOUND_STORAGE_KEY, serializeMuted(next));
    } catch {
      // Ignore — active session still honors the choice.
    }
  }, []);

  const ensureAudioCtx = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtxRef.current) {
      try {
        audioCtxRef.current = new Ctor();
      } catch {
        return null;
      }
    }
    return audioCtxRef.current;
  }, []);

  const play = useCallback(
    (kind: FeedbackKind) => {
      if (muted) return;
      const ctx = ensureAudioCtx();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }
      const start = ctx.currentTime;
      for (const tone of TONES[kind]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = tone.frequency;
        const toneStart = start + tone.offset;
        gain.gain.setValueAtTime(0, toneStart);
        gain.gain.linearRampToValueAtTime(0.15, toneStart + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, toneStart + tone.duration);
        osc.connect(gain).connect(ctx.destination);
        osc.start(toneStart);
        osc.stop(toneStart + tone.duration + 0.02);
      }
    },
    [muted, ensureAudioCtx],
  );

  const value = useMemo<SoundContextValue>(() => ({ muted, setMuted, play }), [muted, setMuted, play]);

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
}

export function useSound(): SoundContextValue {
  const ctx = useContext(SoundContext);
  if (!ctx) {
    throw new Error('useSound must be used within SoundProvider');
  }
  return ctx;
}

export function SoundMuteToggle({ className }: { className?: string }) {
  const { muted, setMuted } = useSound();
  return (
    <Button
      type="button"
      size="sm"
      variant={muted ? 'outline' : 'default'}
      aria-pressed={muted}
      aria-label={muted ? 'おとを つける' : 'おとを けす'}
      onClick={() => setMuted(!muted)}
      className={className}
    >
      {muted ? '🔇 おとオフ' : '🔊 おとオン'}
    </Button>
  );
}
