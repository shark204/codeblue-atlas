'use client';

import React from "react";

/** Exported long-press tuning constants */
export const LONG_PRESS_CONFIG = {
  delayMs: 460,
  moveTolerancePx: 8,
  dimOpacity: 0.35,
} as const;

export interface LongPressRingState {
  active: boolean;
  x: number;
  y: number;
  key: number;
}

/**
 * Lightweight circular progress ring rendered under the user's finger
 * during a 460ms long-press so selection registration is visually clear.
 */
export function LongPressRing({ state }: { state: LongPressRingState | null }) {
  if (!state || !state.active) return null;

  const size = 56;
  const stroke = 3.5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;

  return (
    <div
      key={state.key}
      aria-hidden="true"
      className="pointer-events-none fixed z-50"
      style={{
        left: state.x - size / 2,
        top: state.y - size / 2,
        width: size,
        height: size,
      }}
    >
      <style>{`
        @keyframes cbLongPressFill {
          from { stroke-dashoffset: ${circ}; }
          to   { stroke-dashoffset: 0; }
        }
      `}</style>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 drop-shadow-[0_0_8px_rgba(34,211,238,0.8)]">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="rgba(11, 17, 32, 0.32)"
          stroke="rgba(255, 255, 255, 0.22)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#22d3ee"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ}
          style={{
            animation: `cbLongPressFill ${LONG_PRESS_CONFIG.delayMs}ms linear forwards`,
          }}
        />
      </svg>
    </div>
  );
}
