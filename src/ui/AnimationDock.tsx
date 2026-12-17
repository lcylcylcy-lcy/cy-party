import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import { WARDROBE_PREVIEW_ANIMATIONS } from '../animation/AnimationManager';
import { ANIMATION_LIST } from '../core/constants';
import type { CharacterAnimationId } from '../core/types';

interface AnimationDockProps {
  activeAnimation: CharacterAnimationId;
  collapsed: boolean;
  onSelectAnimation: (anim: CharacterAnimationId) => void;
  onToggleCollapsed: () => void;
  onResetCamera?: () => void;
  compact?: boolean;
}

export function AnimationDock({
  activeAnimation,
  collapsed,
  onSelectAnimation,
  onToggleCollapsed,
  onResetCamera,
  compact = false,
}: AnimationDockProps) {
  const previewItems = ANIMATION_LIST.filter((a) =>
    WARDROBE_PREVIEW_ANIMATIONS.includes(a.id),
  );

  return (
    <div className="pointer-events-auto flex flex-col items-stretch gap-2 max-w-full w-full min-w-0 shrink-0">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-expanded={!collapsed}
          className={`game-btn game-btn-cream ${
            compact ? 'min-h-[44px] px-3 rounded-xl text-[13px]' : 'min-h-[44px] px-3.5 rounded-full text-[13px]'
          } font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0`}
        >
          {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{collapsed ? '展開動作預覽' : '收合動作預覽'}</span>
        </button>

        {onResetCamera && (
          <button
            type="button"
            onClick={onResetCamera}
            className={`game-btn game-btn-sky ${
              compact ? 'min-h-[44px] px-3 rounded-xl text-[13px]' : 'min-h-[44px] px-3.5 rounded-full text-[13px]'
            } font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>重設視角</span>
          </button>
        )}
      </div>

      {!collapsed && (
        <div
          className={`${
            compact
              ? 'bg-slate-100/95 border border-slate-200/90 rounded-2xl p-2 grid grid-cols-6 gap-1.5'
              : 'game-panel rounded-2xl p-2 flex items-center gap-1.5 max-w-full overflow-x-auto no-scrollbar'
          }`}
        >
          {previewItems.map((anim) => {
            const active = anim.id === activeAnimation;
            return (
              <button
                key={anim.id}
                type="button"
                onClick={() => onSelectAnimation(anim.id)}
                className={`game-btn ${
                  compact
                    ? 'min-h-[44px] px-1 rounded-xl text-[13px] whitespace-nowrap'
                    : 'min-h-[44px] px-3.5 rounded-xl text-[13px] sm:text-sm whitespace-nowrap shrink-0'
                } font-extrabold cursor-pointer ${
                  active ? 'game-btn-coral' : 'game-btn-cream'
                }`}
              >
                {anim.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
