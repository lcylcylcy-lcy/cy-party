import { useEffect, useState } from 'react';
import type { MinigameParticipant, RhythmLane } from '../core/types';

interface MultiPlayerRhythmPadsProps {
  humanPlayers: MinigameParticipant[];
  onTapLane: (playerId: string, lane: RhythmLane) => void;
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

const RHYTHM_KEY_MAPS: Record<string, RhythmLane>[] = [
  { KeyA: 'left', KeyW: 'up', KeyS: 'down', KeyD: 'right' },
  { ArrowLeft: 'left', ArrowUp: 'up', ArrowDown: 'down', ArrowRight: 'right' },
  { KeyJ: 'left', KeyI: 'up', KeyK: 'down', KeyL: 'right' },
  { KeyF: 'left', KeyT: 'up', KeyG: 'down', KeyH: 'right' },
];

const SOLO_KEY_MAP: Record<string, RhythmLane> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowRight: 'right',
  KeyD: 'right',
};

const KEY_HINTS = ['WASD', '方向鍵', 'IJKL', 'TFGH'];

function PlayerRhythmCluster({
  player,
  keyMap,
  keyHint,
  compact,
  onTapLane,
}: {
  player: MinigameParticipant;
  keyMap: Record<string, RhythmLane>;
  keyHint: string;
  compact: boolean;
  onTapLane: (playerId: string, lane: RhythmLane) => void;
}) {
  const [activeLane, setActiveLane] = useState<RhythmLane | null>(null);

  const fireLane = (lane: RhythmLane) => {
    setActiveLane(lane);
    onTapLane(player.playerId, lane);
    window.setTimeout(() => {
      setActiveLane((prev) => (prev === lane ? null : prev));
    }, 120);
  };

  useEffect(() => {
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
  }, [player.playerId, onTapLane]);

  if (!compact) {
    return (
      <div className="w-full px-safe pb-safe flex justify-center pointer-events-none select-none">
        <div className="pointer-events-auto game-panel rounded-[26px] p-2 grid grid-cols-4 gap-2 w-full max-w-md">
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
                  boxShadow: isPressed
                    ? `0 1px 0 ${pad.border}, inset 0 2px 3px rgba(0,0,0,0.18)`
                    : `0 4px 0 ${pad.border}, 0 8px 16px rgba(15,23,42,0.15), inset 0 1.5px 0 rgba(255,255,255,0.45)`,
                  transform: isPressed ? 'translateY(3px) scale(0.97)' : 'translateY(0)',
                }}
                className="min-h-[60px] sm:min-h-[68px] rounded-2xl border border-white/80 text-white flex items-center justify-center touch-none cursor-pointer transition-transform duration-75"
                aria-label={`節奏方向 ${pad.label}`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-7 h-7 sm:w-8 sm:h-8 fill-white drop-shadow-xs"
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

  return (
    <div
      className="pointer-events-auto game-panel rounded-2xl p-2 flex flex-col gap-1.5 select-none"
      style={{ boxShadow: `0 10px 24px rgba(15,23,42,0.18), inset 0 2.5px 0 ${player.colorHex}` }}
    >
      <div className="flex items-center justify-between gap-1 px-0.5 text-[10px] font-extrabold text-[#172554]">
        <span className="flex items-center gap-1 truncate max-w-[78px]">
          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: player.colorHex }} />
          P{player.slotIndex + 1}
        </span>
        <span className="hidden lg:inline text-slate-400">{keyHint}</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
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
                boxShadow: isPressed
                  ? `0 1px 0 ${pad.border}`
                  : `0 3px 0 ${pad.border}, inset 0 1px 0 rgba(255,255,255,0.42)`,
                transform: isPressed ? 'translateY(2px)' : 'translateY(0)',
              }}
              className="w-10 h-11 sm:w-11 sm:h-12 rounded-xl border border-white/80 text-white flex items-center justify-center touch-none cursor-pointer transition-transform duration-75"
              aria-label={`${player.name} ${pad.label}`}
            >
              <svg
                viewBox="0 0 24 24"
                className="w-5 h-5 sm:w-6 sm:h-6 fill-white"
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

export function MultiPlayerRhythmPads({
  humanPlayers,
  onTapLane,
}: MultiPlayerRhythmPadsProps) {
  if (humanPlayers.length === 0) return null;

  if (humanPlayers.length === 1) {
    return (
      <PlayerRhythmCluster
        player={humanPlayers[0]}
        keyMap={SOLO_KEY_MAP}
        keyHint="WASD / 方向鍵"
        compact={false}
        onTapLane={onTapLane}
      />
    );
  }

  if (humanPlayers.length === 2) {
    return (
      <>
        <div className="fixed left-2 bottom-2 sm:left-4 sm:bottom-4 pb-safe pl-safe z-20 pointer-events-none select-none">
          <PlayerRhythmCluster
            player={humanPlayers[0]}
            keyMap={RHYTHM_KEY_MAPS[0]}
            keyHint={KEY_HINTS[0]}
            compact={true}
            onTapLane={onTapLane}
          />
        </div>
        <div className="fixed right-2 bottom-2 sm:right-4 sm:bottom-4 pb-safe pr-safe z-20 pointer-events-none select-none">
          <PlayerRhythmCluster
            player={humanPlayers[1]}
            keyMap={RHYTHM_KEY_MAPS[1]}
            keyHint={KEY_HINTS[1]}
            compact={true}
            onTapLane={onTapLane}
          />
        </div>
      </>
    );
  }

  return (
    <>
      <div className="fixed left-2 bottom-2 sm:left-4 sm:bottom-4 pb-safe pl-safe z-20 pointer-events-none select-none">
        <PlayerRhythmCluster
          player={humanPlayers[0]}
          keyMap={RHYTHM_KEY_MAPS[0]}
          keyHint={KEY_HINTS[0]}
          compact={true}
          onTapLane={onTapLane}
        />
      </div>
      <div className="fixed right-2 bottom-2 sm:right-4 sm:bottom-4 pb-safe pr-safe z-20 pointer-events-none select-none">
        <PlayerRhythmCluster
          player={humanPlayers[1]}
          keyMap={RHYTHM_KEY_MAPS[1]}
          keyHint={KEY_HINTS[1]}
          compact={true}
          onTapLane={onTapLane}
        />
      </div>
      {humanPlayers[2] && (
        <div className="fixed left-2 top-14 sm:left-4 sm:top-16 pt-safe pl-safe z-20 pointer-events-none select-none">
          <PlayerRhythmCluster
            player={humanPlayers[2]}
            keyMap={RHYTHM_KEY_MAPS[2]}
            keyHint={KEY_HINTS[2]}
            compact={true}
            onTapLane={onTapLane}
          />
        </div>
      )}
      {humanPlayers[3] && (
        <div className="fixed right-2 top-14 sm:right-4 sm:top-16 pt-safe pr-safe z-20 pointer-events-none select-none">
          <PlayerRhythmCluster
            player={humanPlayers[3]}
            keyMap={RHYTHM_KEY_MAPS[3]}
            keyHint={KEY_HINTS[3]}
            compact={true}
            onTapLane={onTapLane}
          />
        </div>
      )}
    </>
  );
}
