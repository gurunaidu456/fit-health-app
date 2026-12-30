interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  inverted?: boolean;
}

export function BrandLogo({ size = 'md', inverted = false }: BrandLogoProps) {
  const dim = size === 'lg' ? 40 : size === 'sm' ? 26 : 32;
  const textSize =
    size === 'lg'
      ? 'text-3xl tracking-tight'
      : size === 'sm'
        ? 'text-lg tracking-tight'
        : 'text-xl tracking-tight';

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={dim}
        height={dim}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="40"
          height="40"
          rx="12"
          fill={inverted ? '#FFFFFF' : '#0F172A'}
        />
        {/* Food & vitality green arc */}
        <path
          d="M11 26V14C11 12.8954 11.8954 12 13 12H23.5"
          stroke="#16A34A"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path
          d="M11 20H19.5"
          stroke="#16A34A"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        {/* Body & power crimson pulse bar */}
        <path
          d="M27.5 12L27.5 28"
          stroke="#DC2626"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <circle cx="27.5" cy="12" r="2" fill="#DC2626" />
      </svg>
      <span
        className={`font-display font-extrabold whitespace-nowrap ${textSize} ${
          inverted ? 'text-white' : 'text-slate-900'
        }`}
      >
        FIT
      </span>
    </span>
  );
}
