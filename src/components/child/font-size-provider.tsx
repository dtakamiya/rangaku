'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  FONT_SCALE_STORAGE_KEY,
  FONT_SIZE_DEFAULT,
  fontScaleFor,
  isFontSize,
  type FontSize,
} from '@/src/lib/preferences/fontScale';

interface FontSizeContextValue {
  size: FontSize;
  setSize: (next: FontSize) => void;
}

const FontSizeContext = createContext<FontSizeContextValue | null>(null);

function applyScaleToRoot(size: FontSize): void {
  if (typeof document === 'undefined') return;
  document.documentElement.style.setProperty('--font-scale', String(fontScaleFor(size)));
  document.documentElement.dataset.fontSize = size;
}

function resetScaleOnRoot(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.style.removeProperty('--font-scale');
  delete document.documentElement.dataset.fontSize;
}

export function FontSizeProvider({ children }: { children: ReactNode }) {
  const [size, setSizeState] = useState<FontSize>(FONT_SIZE_DEFAULT);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(FONT_SCALE_STORAGE_KEY);
      if (isFontSize(stored)) {
        setSizeState(stored);
        applyScaleToRoot(stored);
        return () => resetScaleOnRoot();
      }
    } catch {
      // Storage unavailable (private mode / disabled); fall through to default.
    }
    applyScaleToRoot(FONT_SIZE_DEFAULT);
    return () => resetScaleOnRoot();
  }, []);

  const setSize = useCallback((next: FontSize) => {
    setSizeState(next);
    applyScaleToRoot(next);
    try {
      window.localStorage.setItem(FONT_SCALE_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors — the active session will still honor the change.
    }
  }, []);

  const value = useMemo<FontSizeContextValue>(() => ({ size, setSize }), [size, setSize]);

  return <FontSizeContext.Provider value={value}>{children}</FontSizeContext.Provider>;
}

export function useFontSize(): FontSizeContextValue {
  const ctx = useContext(FontSizeContext);
  if (!ctx) {
    throw new Error('useFontSize must be used within FontSizeProvider');
  }
  return ctx;
}
