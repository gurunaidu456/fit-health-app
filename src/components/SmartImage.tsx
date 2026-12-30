import { useState } from 'react';
import { Dumbbell, Salad } from 'lucide-react';

interface SmartImageProps {
  src: string;
  alt: string;
  className?: string;
  tone?: 'food' | 'workout' | 'neutral';
}

export function SmartImage({
  src,
  alt,
  className = '',
  tone = 'neutral',
}: SmartImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    const bg =
      tone === 'food'
        ? 'bg-gradient-to-br from-green-50 via-emerald-100/70 to-green-200/50 text-green-700'
        : tone === 'workout'
          ? 'bg-gradient-to-br from-red-50 via-rose-100/70 to-red-200/50 text-red-700'
          : 'bg-gradient-to-br from-slate-100 to-slate-200 text-slate-500';
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 ${bg} ${className}`}
        role="img"
        aria-label={alt}
      >
        {tone === 'workout' ? (
          <Dumbbell className="h-8 w-8 opacity-75" />
        ) : (
          <Salad className="h-8 w-8 opacity-75" />
        )}
        <span className="px-4 text-center text-xs font-medium opacity-80">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
