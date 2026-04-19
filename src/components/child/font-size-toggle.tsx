'use client';

import { Button } from '@/components/ui/button';
import { FONT_SIZE_OPTIONS, labelFor, type FontSize } from '@/src/lib/preferences/fontScale';
import { useFontSize } from './font-size-provider';

interface Props {
  className?: string;
}

export function FontSizeToggle({ className }: Props) {
  const { size, setSize } = useFontSize();

  return (
    <div
      className={className}
      role="radiogroup"
      aria-label="もじのおおきさ"
    >
      <span className="sr-only">もじのおおきさを えらぶ</span>
      <div className="flex gap-2">
        {FONT_SIZE_OPTIONS.map((option: FontSize) => {
          const active = option === size;
          return (
            <Button
              key={option}
              size="sm"
              variant={active ? 'default' : 'outline'}
              role="radio"
              aria-checked={active}
              aria-label={`もじのおおきさ: ${labelFor(option)}`}
              onClick={() => setSize(option)}
            >
              {labelFor(option)}
            </Button>
          );
        })}
      </div>
    </div>
  );
}
