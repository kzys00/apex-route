import type { KartItemType } from '../game/types';

interface ItemIconProps {
  item: KartItemType;
  size?: number;
}

export function ItemIcon({ item, size = 40 }: ItemIconProps) {
  if (item === 'mushroom') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-label="ダッシュキノコ">
        <path
          d="M10 34 C10 14, 54 14, 54 34 Z"
          fill="#ef4444"
          stroke="#7f1d1d"
          strokeWidth="3"
        />
        <circle cx="23" cy="24" r="5" fill="#fff" />
        <circle cx="40" cy="22" r="4.5" fill="#fff" />
        <circle cx="32" cy="17" r="3.5" fill="#fff" />
        <rect
          x="22"
          y="34"
          width="20"
          height="19"
          rx="6"
          fill="#fde68a"
          stroke="#92400e"
          strokeWidth="3"
        />
        <line x1="28" y1="40" x2="28" y2="45" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" />
        <line x1="36" y1="40" x2="36" y2="45" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }

  if (item === 'shell') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-label="ミドリこうら">
        <ellipse cx="32" cy="36" rx="22" ry="18" fill="#16a34a" stroke="#14532d" strokeWidth="3" />
        <path d="M10 38 Q32 48 54 38" fill="none" stroke="#fef08a" strokeWidth="5" strokeLinecap="round" />
        <polygon points="32,20 22,28 26,38 38,38 42,28" fill="#22c55e" stroke="#dcfce7" strokeWidth="2" />
      </svg>
    );
  }

  if (item === 'banana') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-label="バナナ">
        <path
          d="M16 48 C18 32, 34 14, 46 14 C48 26, 38 44, 22 50 Z"
          fill="#facc15"
          stroke="#854d0e"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="M44 12 L48 8"
          stroke="#713f12"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (item === 'star') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-label="スーパースター">
        <polygon
          points="32,6 39,23 58,24 43,36 48,55 32,44 16,55 21,36 6,24 25,23"
          fill="#fde047"
          stroke="#ea580c"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <line x1="27" y1="27" x2="27" y2="34" stroke="#1e293b" strokeWidth="3.2" strokeLinecap="round" />
        <line x1="37" y1="27" x2="37" y2="34" stroke="#1e293b" strokeWidth="3.2" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label="サンダー">
      <polygon
        points="36,6 16,34 30,34 24,58 48,28 34,28"
        fill="#fde047"
        stroke="#0284c7"
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </svg>
  );
}
