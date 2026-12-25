interface BrandMarkProps {
  className?: string;
  strokeColor?: string;
  accentColor?: string;
}

export function BrandMark({
  className = 'w-8 h-8',
  strokeColor = '#FFD44D',
  accentColor = '#A1732C',
}: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Outer optical diamond frame */}
      <path
        d="M32 4L60 32L32 60L4 32L32 4Z"
        stroke={accentColor}
        strokeWidth="1.4"
        strokeOpacity="0.85"
      />
      {/* Almond aperture curve */}
      <path
        d="M9 32C15.5 20.5 23 16 32 16C41 16 48.5 20.5 55 32C48.5 43.5 41 48 32 48C23 48 15.5 43.5 9 32Z"
        stroke={strokeColor}
        strokeWidth="2"
      />
      {/* Iris circle */}
      <circle cx="32" cy="32" r="10.5" stroke={accentColor} strokeWidth="1.6" />
      {/* Precision calibration ticks */}
      <line x1="32" y1="12" x2="32" y2="16" stroke={strokeColor} strokeWidth="1.4" />
      <line x1="32" y1="48" x2="32" y2="52" stroke={strokeColor} strokeWidth="1.4" />
      {/* Central pupil core */}
      <circle cx="32" cy="32" r="4.2" fill={strokeColor} />
    </svg>
  );
}
