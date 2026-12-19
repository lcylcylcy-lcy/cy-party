import { MessageCircle, Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export interface ChatDanmakuItem {
  id: string;
  slot: number;
  name: string;
  colorHex: string;
  text: string;
  lane: number;
  durationSec: number;
}

const QUICK_PHRASES = ['哈哈哈', '好厲害！', '衝啊！', '等等我', '哭哭', '666'];

/**
 * Danmaku chat overlay for online rooms: messages float across the top of
 * the screen with the sender's name/color. Overlay never blocks touches;
 * only the chat button and (when open) the input bar are interactive.
 */
export function OnlineChatDanmaku({
  items,
  onSend,
}: {
  items: ChatDanmakuItem[];
  onSend: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      // Slight delay so the mobile keyboard opens after the bar mounts.
      const t = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [open]);

  const submit = (raw: string) => {
    const text = raw.trim().slice(0, 60);
    if (!text) return;
    onSend(text);
    setDraft('');
    setOpen(false);
  };

  return (
    <>
      {/* Floating messages (never blocks gameplay touches) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-40 overflow-hidden h-[46dvh]">
        {items.map((item) => (
          <div
            key={item.id}
            className="danmaku-item absolute left-0 flex items-center gap-1.5 max-w-[92vw] rounded-full app-glass-dark pl-1.5 pr-3.5 py-1"
            style={{
              top: `calc(env(safe-area-inset-top, 0px) + ${10 + item.lane * 36}px)`,
              animationDuration: `${item.durationSec}s`,
            }}
          >
            <span
              className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[10px] font-black text-white"
              style={{ backgroundColor: item.colorHex }}
            >
              {item.slot + 1}
            </span>
            <span
              className="text-[13px] font-extrabold whitespace-nowrap"
              style={{ color: item.colorHex }}
            >
              {item.name}
            </span>
            <span className="text-[14px] font-bold text-white whitespace-nowrap overflow-hidden text-ellipsis">
              {item.text}
            </span>
          </div>
        ))}
      </div>

      {/* Chat button: right-middle edge, clear of corner joysticks/HUD */}
      {!open && (
        <button
          type="button"
          aria-label="聊天"
          onClick={() => setOpen(true)}
          className="pointer-events-auto absolute right-2 top-1/2 -translate-y-1/2 z-40 w-11 h-11 rounded-full app-glass-dark text-white flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
        >
          <MessageCircle className="w-5 h-5" />
        </button>
      )}

      {/* Input bar */}
      {open && (
        <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-50 px-3 pb-[max(env(safe-area-inset-bottom),10px)] pt-2">
          <div className="mx-auto max-w-xl game-panel app-sheet animate-pop-in p-2.5">
            <div className="flex flex-wrap gap-1.5 mb-2">
              {QUICK_PHRASES.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => submit(phrase)}
                  className="app-pill-btn shrink-0 min-h-[36px] bg-white/85 border border-[rgba(23,37,84,0.09)] shadow-sm text-[#172554] text-[13px] px-3.5 cursor-pointer"
                >
                  {phrase}
                </button>
              ))}
            </div>
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                submit(draft);
              }}
            >
              <button
                type="button"
                aria-label="關閉聊天"
                onClick={() => setOpen(false)}
                className="app-icon-btn shrink-0 w-11 h-11 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
              <input
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value.slice(0, 60))}
                placeholder="打字聊天，訊息會飄過大家畫面…"
                enterKeyHint="send"
                autoComplete="off"
                className="app-input flex-1 min-w-0 h-11 px-4 text-base placeholder:font-bold placeholder:text-[rgba(23,37,84,0.42)]"
              />
              <button
                type="submit"
                aria-label="送出"
                disabled={!draft.trim()}
                className="game-btn game-btn-coral shrink-0 w-11 h-11 rounded-full flex items-center justify-center cursor-pointer"
              >
                <Send className="w-5 h-5" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
