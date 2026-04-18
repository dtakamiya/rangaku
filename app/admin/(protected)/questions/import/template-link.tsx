'use client';

import sample from './sample.json';

export function TemplateLink() {
  const handleClick = () => {
    const blob = new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'questions-template.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 100);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="text-sm text-indigo-600 hover:underline"
    >
      テンプレートをダウンロード
    </button>
  );
}
