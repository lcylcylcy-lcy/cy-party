import { useEffect, useState } from 'react';
import type { RhythmLane } from '../core/types';

interface RhythmPadControlsProps {
  onTapLane: (lane: RhythmLane) => void;
}

const PAD_ITEMS: {
  lane: RhythmLane;
  label: string;
  bg: string;
  border: string;
  rotateDeg: number;
}[] = [
  { lane: 'left', label: '左', bg: '#1689FF', border: '#0E5DB3', rotateDeg: -90 },
  { lane: 'up', label: '上', bg: '#FF2E54', border: '#B91C3B', rotateDeg: 0 },
  { lane: 'down', label: '下', bg: '#0AC470', border: '#078A4F', rotateDeg: 180 },
  { lane: 'right', label: '右', bg: '#FFB800', border: '#B37B00', rotateDeg: 90 },
];

export function RhythmPadControls({ onTapLane }: RhythmPadControlsProps) {
  const [activeLane, setActiveLane] = useState<RhythmLane | null>(null);

  const fireLane = (lane: RhythmLane) => {
    setActiveLane(lane);
    onTapLane(lane);
    window.setTimeout(() => {
      setActiveLane((prev) => (prev === lane ? null : prev));
    }, 130);
  };

  useEffect(() => {
    const keyMap: Record<string, RhythmLane> = {
      ArrowLeft: 'left',
      KeyA: 'left',
      ArrowUp: 'up',
      KeyW: 'up',
      ArrowDown: 'down',
      KeyS: 'down',
      ArrowRight: 'right',
      KeyD: 'right',
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const lane = keyMap[e.code];
      if (lane) {
        e.preventDefault();
        fireLane(lane);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onTapLane]);

  return (
    <div className="w-full px-3 sm:px-6 pb-4 sm:pb-5 flex justify-center pointer-events-none select-none">
      <div className="pointer-events-auto grid grid-cols-4 gap-2.5 sm:gap-4 w-full max-w-md">
        {PAD_ITEMS.map((pad) => {
          const isPressed = activeLane === pad.lane;
          return (
            <button
              key={pad.lane}
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                fireLane(pad.lane);
              }}
              style={{
                backgroundColor: pad.bg,
                boxShadow: isPressed ? `0 2px 0 ${pad.border}` : `0 6px 0 ${pad.border}`,
                transform: isPressed ? 'translateY(4px)' : 'translateY(0)',
              }}
              className="min-h-[64px] sm:min-h-[74px] rounded-2xl border-[3px] border-white text-white flex flex-col items-center justify-center gap-0.5 touch-none cursor-pointer transition-transform duration-75"
              aria-label={`節奏方向 ${pad.label}`}
            >
              <svg
                viewBox="0 0 24 24"
                className="w-8 h-8 sm:w-9 sm:h-9 fill-white drop-shadow"
                style={{ transform: `rotate(${pad.rotateDeg}deg)` }}
              >
                <path d="M12 3.5l7 7.5h-4.5v8.5h-5V11H5l7-7.5z" />
              </svg>
            </button>
          );
        })}
      </div>
    </div>
  );
}
