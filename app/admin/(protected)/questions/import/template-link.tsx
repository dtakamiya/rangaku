'use client';

import { useEffect, useState } from 'react';
import sample from './sample.json';

export function TemplateLink() {
  const [href, setHref] = useState<string>('');

  useEffect(() => {
    const blob = new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    setHref(url);
    return () => URL.revokeObjectURL(url);
  }, []);

  if (!href) return null;
  return (
    <a
      href={href}
      download="questions-template.json"
      className="text-sm text-indigo-600 hover:underline"
    >
      テンプレートをダウンロード
    </a>
  );
}
