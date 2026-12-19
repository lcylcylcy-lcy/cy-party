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
            className="danmaku-item absolute left-0 flex items-center gap-1.5 max-w-[92vw] rounded-full bg-slate-900/55 backdrop-blur-[2px] pl-1.5 pr-3 py-1 shadow-md"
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
          className="pointer-events-auto absolute right-2 top-1/2 -translate-y-1/2 z-40 w-11 h-11 rounded-full bg-slate-900/55 backdrop-blur text-white flex items-center justify-center shadow-lg active:scale-95 transition cursor-pointer"
        >
          <MessageCircle className="w-5 h-5" />
        </button>
      )}

      {/* Input bar */}
      {open && (
        <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-50 px-3 pb-[max(env(safe-area-inset-bottom),10px)] pt-2 bg-gradient-to-t from-slate-900/70 to-transparent">
          <div className="mx-auto max-w-xl">
            <div className="flex gap-1.5 mb-2 overflow-x-auto no-scrollbar">
              {QUICK_PHRASES.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => submit(phrase)}
                  className="shrink-0 rounded-full bg-white/90 text-slate-800 text-[13px] font-extrabold px-3 py-1.5 shadow cursor-pointer active:scale-95 transition"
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
                className="shrink-0 w-11 h-11 rounded-full bg-white/90 text-slate-700 flex items-center justify-center shadow cursor-pointer"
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
                className="flex-1 min-w-0 h-11 rounded-full bg-white px-4 text-base font-bold text-slate-800 placeholder:text-slate-400 shadow outline-none"
              />
              <button
                type="submit"
                aria-label="送出"
                disabled={!draft.trim()}
                className="shrink-0 w-11 h-11 rounded-full bg-[#FF2E54] disabled:opacity-40 text-white flex items-center justify-center shadow cursor-pointer active:scale-95 transition"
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
