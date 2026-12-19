import { useEffect, useRef, useState } from 'react';
import type { MinigameControlInput, MinigameParticipant } from '../core/types';
import { teamColorHex } from '../core/teamMode';

export interface CornerScoreInfo {
  score: number;
  combo?: number;
  eliminated?: boolean;
  active?: boolean;
}

interface MultiPlayerJoysticksProps {
  humanPlayers: MinigameParticipant[];
  actionLabel?: string;
  scoreByPlayerId?: Record<string, CornerScoreInfo>;
  onInputChange: (playerId: string, input: MinigameControlInput) => void;
  /** 'button' = action button only, no joystick.
   *  'axis' = split-axis buttons only (face crane): each player gets just
   *  ◀▶ or just ▲▼, per axisByPlayerId. */
  mode?: 'joystick' | 'button' | 'joystick-only' | 'axis';
  axisByPlayerId?: Record<string, 'h' | 'v'>;
}

interface KeyBindingSet {
  left: string[];
  right: string[];
  up: string[];
  down: string[];
  action: string[];
  hint: string;
}

const SOLO_BINDINGS: KeyBindingSet = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  action: ['Space', 'Enter'],
  hint: 'WASD / 方向鍵',
};

const MULTI_BINDINGS: KeyBindingSet[] = [
  {
    left: ['KeyA'],
    right: ['KeyD'],
    up: ['KeyW'],
    down: ['KeyS'],
    action: ['Space'],
    hint: 'WASD',
  },
  {
    left: ['ArrowLeft'],
    right: ['ArrowRight'],
    up: ['ArrowUp'],
    down: ['ArrowDown'],
    action: ['Enter'],
    hint: '方向鍵',
  },
  {
    left: ['KeyJ'],
    right: ['KeyL'],
    up: ['KeyI'],
    down: ['KeyK'],
    action: ['KeyU'],
    hint: 'IJKL',
  },
  {
    left: ['KeyF'],
    right: ['KeyH'],
    up: ['KeyT'],
    down: ['KeyG'],
    action: ['KeyR'],
    hint: 'TFGH',
  },
];

interface PlayerControlPodProps {
  player: MinigameParticipant;
  bindings: KeyBindingSet;
  actionLabel: string;
  compact: boolean;
  /** 2 humans get roomy pods; 3-4 humans shrink so corners never collide. */
  podSize?: 'large' | 'small';
  scoreInfo?: CornerScoreInfo;
  mirrorRight?: boolean;
  /** Top-corner pods (P3/P4) rotate 180deg to face the player across the phone. */
  rotated?: boolean;
  mode?: 'joystick' | 'button' | 'joystick-only' | 'axis';
  axis?: 'h' | 'v';
  onInputChange: (playerId: string, input: MinigameControlInput) => void;
}

function PlayerControlPod({
  player,
  bindings,
  actionLabel,
  compact,
  podSize = 'large',
  scoreInfo,
  mirrorRight = false,
  rotated = false,
  mode = 'joystick',
  axis = 'h',
  onInputChange,
}: PlayerControlPodProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const stickVecRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const keyStateRef = useRef<Set<string>>(new Set());
  const actionCountRef = useRef<number>(0);

  const [knobPos, setKnobPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [actionPressed, setActionPressed] = useState<boolean>(false);
  const [axisDir, setAxisDir] = useState<number>(0);
  const axisDirRef = useRef<number>(0);

  const emitCombined = () => {
    const keys = keyStateRef.current;
    let kx = 0;
    let ky = 0;
    if (bindings.left.some((c) => keys.has(c))) kx -= 1;
    if (bindings.right.some((c) => keys.has(c))) kx += 1;
    if (bindings.up.some((c) => keys.has(c))) ky -= 1;
    if (bindings.down.some((c) => keys.has(c))) ky += 1;

    if (mode === 'axis') {
      // Only this player's axis exists: ◀▶ player emits moveX, ▲▼ moveY.
      // In a 180deg-rotated pod the arrows face the across-the-phone
      // player, so their ◀ is screen-right: invert to move the crane
      // the way the arrow points from their seat.
      const flip = rotated ? -1 : 1;
      const dir = axisDirRef.current * flip;
      onInputChange(player.playerId, {
        moveX: axis === 'h' ? Math.max(-1, Math.min(1, dir + kx)) : 0,
        moveY: axis === 'v' ? Math.max(-1, Math.min(1, dir + ky)) : 0,
        actionTriggerCount: actionCountRef.current,
      });
      return;
    }
    let mx = stickVecRef.current.x + kx;
    let my = stickVecRef.current.y + ky;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    onInputChange(player.playerId, {
      moveX: mx,
      moveY: my,
      actionTriggerCount: actionCountRef.current,
    });
  };

  const triggerAction = () => {
    actionCountRef.current += 1;
    setActionPressed(true);
    emitCombined();
    window.setTimeout(() => setActionPressed(false), 140);
  };

  useEffect(() => {
    const moveCodes = new Set([
      ...bindings.left,
      ...bindings.right,
      ...bindings.up,
      ...bindings.down,
    ]);
    const actionCodes = new Set(bindings.action);

    const onKeyDown = (e: KeyboardEvent) => {
      if (moveCodes.has(e.code)) {
        if (!keyStateRef.current.has(e.code)) {
          keyStateRef.current.add(e.code);
          emitCombined();
        }
      } else if (actionCodes.has(e.code) && !e.repeat) {
        e.preventDefault();
        triggerAction();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (keyStateRef.current.delete(e.code)) {
        emitCombined();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player.playerId]);

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.34;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius && dist > 0) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    // Screen-absolute mapping for every corner, rotated pods included:
    // dx/dy come from client coordinates, so the character always moves
    // in the direction the finger pushes on screen. The across-the-phone
    // player pushing away from themselves (toward screen bottom) moves
    // their character toward screen bottom / into the arena; pushing
    // toward themselves moves it toward screen top. Keyboard bindings
    // use the same screen axes (up key = moveY -1 = screen up).
    stickVecRef.current = {
      x: maxRadius > 0 ? dx / maxRadius : 0,
      y: maxRadius > 0 ? dy / maxRadius : 0,
    };
    setKnobPos({ x: dx, y: dy });
    emitCombined();
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    stickVecRef.current = { x: 0, y: 0 };
    setKnobPos({ x: 0, y: 0 });
    emitCombined();
  };

  // Compact pods use fixed sizes capped by viewport height: Tailwind sm:
  // breakpoints key off width, so a landscape phone (844px wide) would
  // otherwise get tablet-sized pods that reach toward the arena center.
  const stickOuterSize = !compact
    ? 'w-28 h-28'
    : podSize === 'large'
      ? 'w-[min(88px,22dvh)] h-[min(88px,22dvh)]'
      : 'w-[min(72px,18.5dvh)] h-[min(72px,18.5dvh)]';
  const stickInnerWell = !compact ? 'w-16 h-16' : podSize === 'large' ? 'w-12 h-12' : 'w-10 h-10';
  const stickCapSize = !compact
    ? 'w-12 h-12'
    : podSize === 'large'
      ? 'w-10 h-10'
      : 'w-8 h-8';

  const joystickEl = (
    <div
      ref={padRef}
      onPointerDown={(e) => {
        e.preventDefault();
        pointerIdRef.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateStickFromPointer(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        updateStickFromPointer(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        resetStick();
      }}
      onPointerCancel={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        resetStick();
      }}
      className={`pointer-events-auto relative ${stickOuterSize} rounded-full flex items-center justify-center touch-none cursor-grab active:cursor-grabbing`}
      style={{
        background: `radial-gradient(circle at 32% 26%, rgba(255,255,255,0.42) 0%, ${player.colorHex}59 55%, rgba(15,23,42,0.38) 100%)`,
        backdropFilter: 'blur(10px) saturate(1.6)',
        WebkitBackdropFilter: 'blur(10px) saturate(1.6)',
        boxShadow:
          '0 14px 28px rgba(15,23,42,0.22), inset 0 2px 3px rgba(255,255,255,0.95), inset 0 -4px 10px rgba(148,163,184,0.32)',
        border: `2.5px solid ${player.colorHex}`,
      }}
      aria-label={`${player.name} 搖桿`}
    >
      {/* Smooth Concave Gimbal Well + Cardinal Micro-Notches */}
      <div
        className={`${stickInnerWell} rounded-full pointer-events-none relative`}
        style={{
          background: 'radial-gradient(circle at 50% 60%, rgba(255,255,255,0.35) 0%, rgba(255,255,255,0.08) 100%)',
          boxShadow: 'inset 0 2px 6px rgba(15,23,42,0.12)',
        }}
      >
        <span className="absolute top-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-slate-400/55" />
        <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-slate-400/55" />
        <span className="absolute left-1 top-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-slate-400/55" />
        <span className="absolute right-1 top-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-slate-400/55" />
      </div>

      {/* Tactile Glossy Metallic-Rim Thumb Dome */}
      <div
        className={`absolute ${stickCapSize} rounded-full pointer-events-none transition-transform duration-75 flex items-center justify-center`}
        style={{
          background: `radial-gradient(circle at 32% 26%, rgba(255,255,255,0.85) 0%, ${player.colorHex} 48%, ${player.colorHex} 100%)`,
          boxShadow:
            '0 8px 16px rgba(15,23,42,0.28), 0 2px 4px rgba(15,23,42,0.16), inset 0 2px 2px rgba(255,255,255,0.75)',
          border: '2px solid rgba(255,255,255,0.92)',
          // Inside a 180deg-rotated pod, local translate axes point opposite
          // to the screen, so negate to keep the knob under the finger.
          transform: `translate(${rotated ? -knobPos.x : knobPos.x}px, ${rotated ? -knobPos.y : knobPos.y}px) `,
        }}
      >
        <span className="w-2.5 h-2.5 rounded-full bg-white/35" />
      </div>
    </div>
  );

  const actionBtnSize = !compact
    ? 'w-20 h-20 text-sm'
    : podSize === 'large'
      ? 'w-[min(60px,15dvh)] h-[min(60px,15dvh)] text-[13px]'
      : 'w-[min(50px,13dvh)] h-[min(50px,13dvh)] text-[12px]';

  const actionBtnEl = (
    <button
      type="button"
      onPointerDown={(e) => {
        e.preventDefault();
        triggerAction();
      }}
      style={{
        background: `linear-gradient(180deg, ${player.colorHex}F2 0%, ${player.colorHex} 55%, ${player.colorHex}D9 100%)`,
        backdropFilter: 'blur(10px) saturate(1.6)',
        WebkitBackdropFilter: 'blur(10px) saturate(1.6)',
        borderColor: `${player.colorHex}E6`,
        boxShadow: actionPressed
          ? '0 2px 8px rgba(15,23,42,0.26), inset 0 2px 4px rgba(0,0,0,0.2)'
          : '0 10px 22px rgba(15,23,42,0.26), 0 3px 0 rgba(15,23,42,0.22), inset 0 2px 2px rgba(255,255,255,0.55)',
      }}
      className={`pointer-events-auto ${actionBtnSize} rounded-full border-2 border-white/90 text-white flex flex-col items-center justify-center gap-0.5 font-display font-extrabold touch-none cursor-pointer transition-transform ${
        actionPressed ? 'scale-93 translate-y-0.5' : 'scale-100'
      }`}
      aria-label={`${player.name} ${actionLabel}`}
    >
      <svg viewBox="0 0 24 24" className={compact ? 'w-4.5 h-4.5 fill-current drop-shadow' : 'w-6 h-6 fill-current drop-shadow'}>
        <path d="M12 3.5l6.5 7h-4v7.5h-5v-7.5h-4L12 3.5z" />
      </svg>
      <span className="text-[11px] leading-none whitespace-nowrap" style={{ textShadow: '0 1px 2px rgba(0,0,0,0.35)' }}>{actionLabel}</span>
    </button>
  );


  const axisBtnSize = !compact
    ? 'w-[72px] h-[72px] text-3xl'
    : podSize === 'large'
      ? 'w-[min(56px,14.5dvh)] h-[min(56px,14.5dvh)] text-2xl'
      : 'w-[min(48px,12.5dvh)] h-[min(48px,12.5dvh)] text-xl';
  const axisButton = (dir: -1 | 1, glyph: string, label: string) => (
    <button
      type="button"
      aria-label={`${player.name} ${label}`}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        axisDirRef.current = dir;
        setAxisDir(dir);
        emitCombined();
      }}
      onPointerUp={(e) => {
        e.preventDefault();
        if (axisDirRef.current === dir) {
          axisDirRef.current = 0;
          setAxisDir(0);
          emitCombined();
        }
      }}
      onPointerCancel={() => {
        if (axisDirRef.current === dir) {
          axisDirRef.current = 0;
          setAxisDir(0);
          emitCombined();
        }
      }}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        background: `linear-gradient(180deg, ${player.colorHex}F2 0%, ${player.colorHex} 55%, ${player.colorHex}D9 100%)`,
        backdropFilter: 'blur(10px) saturate(1.6)',
        WebkitBackdropFilter: 'blur(10px) saturate(1.6)',
        boxShadow: axisDir === dir
          ? '0 2px 8px rgba(15,23,42,0.3), inset 0 3px 6px rgba(0,0,0,0.25)'
          : '0 10px 22px rgba(15,23,42,0.26), 0 3px 0 rgba(15,23,42,0.22), inset 0 2px 2px rgba(255,255,255,0.55)',
      }}
      className={`pointer-events-auto ${axisBtnSize} rounded-full border-2 border-white/90 text-white flex items-center justify-center font-display font-black touch-none cursor-pointer select-none transition-transform ${
        axisDir === dir ? 'scale-93 translate-y-0.5' : 'scale-100'
      }`}
    >
      <span style={{ textShadow: '0 1px 2px rgba(0,0,0,0.35)' }}>{glyph}</span>
    </button>
  );
  const axisButtonsEl = (
    <div className={`flex ${axis === 'v' ? 'flex-col' : 'flex-row'} items-center gap-2`}>
      {axis === 'h' ? (
        <>{axisButton(-1, '◀', '吊臂左移')}{axisButton(1, '▶', '吊臂右移')}</>
      ) : (
        <>{axisButton(-1, '▲', '吊臂上移')}{axisButton(1, '▼', '吊臂下移')}</>
      )}
    </div>
  );

  if (!compact) {
    if (mode === 'axis') {
      return (
        <div className="w-full px-safe pb-safe flex items-end justify-center pointer-events-none select-none">
          {axisButtonsEl}
        </div>
      );
    }
    if (mode === 'button') {
      return (
        <div className="w-full px-safe pb-safe flex items-end justify-end pointer-events-none select-none">
          {actionBtnEl}
        </div>
      );
    }
    return (
      <div className="w-full px-safe pb-safe flex items-end justify-between pointer-events-none select-none">
        {joystickEl}
        {mode !== 'joystick-only' && actionBtnEl}
      </div>
    );
  }

  // When rotated 180deg the visual left/right and top/bottom flip, so the
  // DOM layout mirrors the other way: after rotation the joystick still
  // ends up outermost in the corner, the action button beside it along the
  // edge, and the score badge on the arena side, readable from across.
  const domMirrorRight = rotated ? !mirrorRight : mirrorRight;
  return (
    <div
      className={`flex flex-col gap-2 pointer-events-none select-none ${rotated ? 'rotate-180' : ''}`}
    >
      <div
        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xl bg-white/95 shadow-md text-[13px] font-extrabold text-[#172554] ${
          domMirrorRight ? 'self-end' : 'self-start'
        } ${scoreInfo?.eliminated ? 'opacity-50' : ''} ${
          scoreInfo?.active ? 'ring-2 ring-[#FFB800]' : ''
        }`}
        style={{ boxShadow: `inset 4px 0 0 ${teamColorHex(player) ?? player.colorHex}, 0 6px 16px rgba(15,23,42,0.18)` }}
        aria-label={`${player.name} ${scoreInfo ? `${Math.round(scoreInfo.score)} 分` : ''}`}
      >
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: teamColorHex(player) ?? player.colorHex }}
        />
        <span className="truncate max-w-[68px]">P{player.slotIndex + 1}</span>
        {player.teamIndex !== undefined && (
          <span
            className="px-1 rounded-md text-[11px] font-extrabold text-white"
            style={{ backgroundColor: teamColorHex(player) ?? undefined }}
          >
            {player.isSolo ? '👑' : player.teamIndex === 0 ? '紅' : '藍'}
          </span>
        )}
        {scoreInfo && (
          <span className="font-display text-base leading-none tabular-nums">
            {Math.round(scoreInfo.score)}
          </span>
        )}
        {scoreInfo?.combo !== undefined && scoreInfo.combo >= 3 && (
          <span className="text-[11px] font-extrabold text-[#A855F7]">x{scoreInfo.combo}</span>
        )}
        <span className="hidden lg:inline text-[11px] text-slate-400">{bindings.hint}</span>
      </div>
      <div className={`flex items-center gap-1.5 ${domMirrorRight ? 'flex-row-reverse' : 'flex-row'}`}>
        {mode === 'axis' ? axisButtonsEl : (
          <>
            {mode !== 'button' && joystickEl}
            {mode !== 'joystick-only' && actionBtnEl}
          </>
        )}
      </div>
    </div>
  );
}

// Joystick corner follows the player's slot, matching where their character
// spawns on screen: P1 bottom-left, P2 bottom-right, P3 top-left, P4 top-right.
// (Indexing by human order instead would misplace pods when AI fills a slot.)
const SLOT_CORNER_CLASS = [
  'fixed left-[max(0.375rem,env(safe-area-inset-left))] bottom-[max(0.375rem,env(safe-area-inset-bottom))] z-20 pointer-events-none select-none',
  'fixed right-[max(0.375rem,env(safe-area-inset-right))] bottom-[max(0.375rem,env(safe-area-inset-bottom))] z-20 pointer-events-none select-none',
  'fixed left-[max(0.375rem,env(safe-area-inset-left))] top-[max(0.375rem,env(safe-area-inset-top))] z-20 pointer-events-none select-none',
  'fixed right-[max(0.375rem,env(safe-area-inset-right))] top-[max(0.375rem,env(safe-area-inset-top))] z-20 pointer-events-none select-none',
];

export function MultiPlayerJoysticks({
  humanPlayers,
  actionLabel = '跳躍',
  scoreByPlayerId,
  onInputChange,
  mode = 'joystick',
  axisByPlayerId,
}: MultiPlayerJoysticksProps) {
  if (humanPlayers.length === 0) return null;

  if (humanPlayers.length === 1) {
    return (
      <PlayerControlPod
        player={humanPlayers[0]}
        bindings={SOLO_BINDINGS}
        actionLabel={actionLabel}
        compact={false}
        mode={mode}
        axis={axisByPlayerId?.[humanPlayers[0].playerId] ?? 'h'}
        onInputChange={onInputChange}
      />
    );
  }

  return (
    <>
      {humanPlayers.map((player) => {
        const slot = Math.min(Math.max(player.slotIndex, 0), 3);
        return (
          <div key={player.playerId} className={SLOT_CORNER_CLASS[slot]}>
            <PlayerControlPod
              player={player}
              bindings={MULTI_BINDINGS[slot]}
              actionLabel={actionLabel}
              compact={true}
              podSize={humanPlayers.length <= 2 ? 'large' : 'small'}
              scoreInfo={scoreByPlayerId?.[player.playerId]}
              mirrorRight={slot % 2 === 1}
              rotated={slot >= 2}
              mode={mode}
              axis={axisByPlayerId?.[player.playerId] ?? 'h'}
              onInputChange={onInputChange}
            />
          </div>
        );
      })}
    </>
  );
}

/**
 * Full-screen swipe layer (fruit slicing): the finger IS the blade.
 * Emits the touch point as NDC in moveX/moveY (-1..1, y up); moveX=10
 * means "no touch". Multi-human: a touch drives the human whose station
 * column it starts in. Keyboard fallback moves a virtual point (solo).
 */
export function MultiPlayerSwipeLayer({
  humanPlayers,
  onInputChange,
  tapAction = false,
}: {
  humanPlayers: MinigameParticipant[];
  onInputChange: (playerId: string, input: MinigameControlInput) => void;
  /** Touch-maker games: every finger-down also counts as an action press
   *  (tap to seal / rapid-tap sprinkle), synced online like a button. */
  tapAction?: boolean;
}) {
  const pointersRef = useRef<Map<number, string>>(new Map());
  const actionCountsRef = useRef<Map<string, number>>(new Map());
  const keyPointRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const keysRef = useRef<Set<string>>(new Set());

  const emit = (playerId: string, x: number, y: number) => {
    onInputChange(playerId, {
      moveX: x,
      moveY: y,
      actionTriggerCount: actionCountsRef.current.get(playerId) ?? 0,
    });
  };

  const playerForX = (clientX: number): MinigameParticipant | null => {
    if (humanPlayers.length === 0) return null;
    if (humanPlayers.length === 1) return humanPlayers[0];
    const sorted = [...humanPlayers].sort((a, b) => a.slotIndex - b.slotIndex);
    const idx = Math.min(
      sorted.length - 1,
      Math.max(0, Math.floor((clientX / window.innerWidth) * sorted.length)),
    );
    return sorted[idx];
  };

  useEffect(() => {
    if (humanPlayers.length !== 1) return;
    const pid = humanPlayers[0].playerId;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const keys = keysRef.current;
      let dx = 0;
      let dy = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) dy += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) dy -= 1;
      if (dx !== 0 || dy !== 0) {
        keyPointRef.current.x = Math.max(-1, Math.min(1, keyPointRef.current.x + dx * dt * 2.6));
        keyPointRef.current.y = Math.max(-1, Math.min(1, keyPointRef.current.y + dy * dt * 2.6));
        emit(pid, keyPointRef.current.x, keyPointRef.current.y);
      }
      raf = requestAnimationFrame(loop);
    };
    const down = (e: KeyboardEvent) => {
      if (tapAction && (e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
        e.preventDefault();
        actionCountsRef.current.set(pid, (actionCountsRef.current.get(pid) ?? 0) + 1);
        emit(pid, keyPointRef.current.x, keyPointRef.current.y);
        return;
      }
      keysRef.current.add(e.code);
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.code);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [humanPlayers.length]);

  const toNdc = (e: React.PointerEvent) => ({
    x: (e.clientX / window.innerWidth) * 2 - 1,
    y: -((e.clientY / window.innerHeight) * 2 - 1),
  });

  return (
    <div
      className="fixed inset-0 z-10 touch-none select-none pointer-events-auto"
      aria-label={tapAction ? '觸控製作區' : '滑動揮刀區'}
      onPointerDown={(e) => {
        e.preventDefault();
        const player = playerForX(e.clientX);
        if (!player) return;
        if (tapAction) {
          actionCountsRef.current.set(
            player.playerId,
            (actionCountsRef.current.get(player.playerId) ?? 0) + 1,
          );
        }
        pointersRef.current.set(e.pointerId, player.playerId);
        e.currentTarget.setPointerCapture(e.pointerId);
        const ndc = toNdc(e);
        emit(player.playerId, ndc.x, ndc.y);
      }}
      onPointerMove={(e) => {
        e.preventDefault();
        const pid = pointersRef.current.get(e.pointerId);
        if (!pid) return;
        const ndc = toNdc(e);
        emit(pid, ndc.x, ndc.y);
      }}
      onPointerUp={(e) => {
        const pid = pointersRef.current.get(e.pointerId);
        if (!pid) return;
        pointersRef.current.delete(e.pointerId);
        emit(pid, 10, 10);
      }}
      onPointerCancel={(e) => {
        const pid = pointersRef.current.get(e.pointerId);
        if (!pid) return;
        pointersRef.current.delete(e.pointerId);
        emit(pid, 10, 10);
      }}
    />
  );
}
