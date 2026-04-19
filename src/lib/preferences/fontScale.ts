export const FONT_SIZE_OPTIONS = ['medium', 'large', 'xlarge'] as const;
export type FontSize = (typeof FONT_SIZE_OPTIONS)[number];

export const FONT_SCALE_STORAGE_KEY = 'rangaku:font-size';
export const FONT_SIZE_DEFAULT: FontSize = 'medium';

const SCALE_MAP: Record<FontSize, number> = {
  medium: 1,
  large: 1.15,
  xlarge: 1.3,
};

export function fontScaleFor(size: FontSize): number {
  return SCALE_MAP[size];
}

export function isFontSize(value: unknown): value is FontSize {
  return typeof value === 'string' && (FONT_SIZE_OPTIONS as readonly string[]).includes(value);
}

export function labelFor(size: FontSize): string {
  switch (size) {
    case 'medium':
      return '中';
    case 'large':
      return '大';
    case 'xlarge':
      return '特大';
  }
}
