import { useEffect, useRef, useState } from 'react';
import type { MinigameControlInput } from '../core/types';

interface VirtualJoystickProps {
  actionLabel?: string;
  accentHex?: string;
  onInputChange: (input: MinigameControlInput) => void;
}

export function VirtualJoystick({
  actionLabel = '跳躍',
  accentHex = '#FF2E54',
  onInputChange,
}: VirtualJoystickProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const stickVecRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const keyStateRef = useRef<Set<string>>(new Set());
  const actionCountRef = useRef<number>(0);

  const [knobPos, setKnobPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [actionPressed, setActionPressed] = useState<boolean>(false);

  const emitCombined = () => {
    const keys = keyStateRef.current;
    let kx = 0;
    let ky = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) kx -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) kx += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) ky -= 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) ky += 1;

    let mx = stickVecRef.current.x + kx;
    let my = stickVecRef.current.y + ky;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    onInputChange({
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
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'KeyW' ||
        e.code === 'KeyA' ||
        e.code === 'KeyS' ||
        e.code === 'KeyD'
      ) {
        if (!keyStateRef.current.has(e.code)) {
          keyStateRef.current.add(e.code);
          emitCombined();
        }
      } else if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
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
  }, []);

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius && dist > 0) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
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

  return (
    <div className="w-full px-4 sm:px-7 pb-4 sm:pb-5 flex items-end justify-between pointer-events-none select-none">
      {/* Left Thumb Virtual Joystick */}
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
        className="pointer-events-auto relative w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-white/85 border-[3px] border-white shadow-[0_8px_20px_rgba(15,23,42,0.28)] flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
        aria-label="虛擬移動搖桿"
      >
        <div className="w-16 h-16 rounded-full border-2 border-dashed border-slate-300 pointer-events-none" />
        <div
          className="absolute w-12 h-12 sm:w-14 sm:h-14 rounded-full border-[3px] border-white shadow-lg pointer-events-none transition-transform duration-75"
          style={{
            backgroundColor: accentHex,
            transform: `translate(${knobPos.x}px, ${knobPos.y}px)`,
          }}
        />
      </div>

      {/* Right Thumb Primary Action Button */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          triggerAction();
        }}
        className={`pointer-events-auto game-btn game-btn-gold w-20 h-20 sm:w-24 sm:h-24 rounded-full flex flex-col items-center justify-center gap-0.5 font-display font-extrabold text-sm sm:text-base touch-none cursor-pointer transition-transform ${
          actionPressed ? 'scale-95' : 'scale-100'
        }`}
        aria-label={actionLabel}
      >
        <svg viewBox="0 0 24 24" className="w-7 h-7 fill-current">
          <path d="M12 3l6.5 7h-4v8h-5v-8h-4L12 3z" />
        </svg>
        <span>{actionLabel}</span>
      </button>
    </div>
  );
}
