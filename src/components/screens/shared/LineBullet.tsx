import React from 'react';
import type { LineId } from '@/lib/types';

// Official Sound Transit Line Green / Line Blue (matches soundtransit.org & GTFS routes.txt).
// Brand icon alternate variants: 1 Line #3dae2b (PMS 361 C), 2 Line #00a0df (PMS 299 C).
export const LINE_BULLET_HEX: Readonly<Record<LineId, string>> = {
  '1': '#28813f',
  '2': '#007cad',
};

export interface LineBulletProps {
  lineId: LineId;
  className?: string;
  size?: number | string;
}

export function LineBullet({ lineId, className = '', size }: LineBulletProps) {
  const fill = LINE_BULLET_HEX[lineId];
  const style: React.CSSProperties | undefined =
    size !== undefined
      ? { width: size, height: size, fontSize: `calc(${typeof size === 'number' ? `${size}px` : size} * 0.62)` }
      : undefined;

  return (
    <span
      role="img"
      aria-label={`${lineId} Line`}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold leading-none text-white select-none ${className}`}
      style={{ backgroundColor: fill, ...style }}
    >
      {lineId}
    </span>
  );
}
