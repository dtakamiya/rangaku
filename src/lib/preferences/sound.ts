export const SOUND_STORAGE_KEY = 'rangaku:sound-muted';

export function isMuted(value: string | null): boolean {
  return value === '1' || value === 'true';
}

export function serializeMuted(muted: boolean): string {
  return muted ? '1' : '0';
}
