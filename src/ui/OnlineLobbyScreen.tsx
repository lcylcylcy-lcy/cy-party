import { useState } from 'react';
import type { PlayerConfig } from '../players/types';
import { PLAYER_COLORS } from '../players/PlayerManager';
import { BoardRegistry } from '../board/BoardRegistry';
import { PlayerBadgeAvatar } from './GameIcons';
import type { RoomInteractionKind } from '../scene/OnlineRoomScene';

export interface OnlineLobbyState {
  role: 'host' | 'guest';
  roomCode: string;
  mySlot: number;
  players: PlayerConfig[];
  status: 'connecting' | 'waiting' | 'starting' | 'disconnected';
  notice: string | null;
  readySlots?: boolean[];
  boardId?: string;
}

interface OnlineLobbyScreenProps {
  lobby: OnlineLobbyState | null;
  myName: string;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onStartGame: (fillAi: boolean) => void;
  onToggleReady?: () => void;
  onUpdateMyConfig?: (patch: { name?: string; colorId?: string }) => void;
  onSelectBoard?: (boardId: string) => void;
  onKick?: (slot: number) => void;
  onInteract?: (kind: RoomInteractionKind) => void;
  onLeave: () => void;
  onBack: () => void;
}

const STATUS_TEXT: Record<OnlineLobbyState['status'], string> = {
  connecting: '連線中…',
  waiting: '等待開始',
  starting: '開始中…',
  disconnected: '已斷線',
};

const INTERACTIONS: { kind: RoomInteractionKind; label: string }[] = [
  { kind: 'wave', label: '👋 揮手' },
  { kind: 'dance', label: '💃 跳舞' },
  { kind: 'spin', label: '🌀 轉圈' },
  { kind: 'pillow', label: '🛏️ 丟枕頭' },
  { kind: 'heart', label: '❤️ 愛心' },
];

export function OnlineLobbyScreen({
  lobby, myName, onCreateRoom, onJoinRoom, onStartGame, onToggleReady,
  onUpdateMyConfig, onSelectBoard, onKick, onInteract, onLeave, onBack,
}: OnlineLobbyScreenProps) {
  const [joinCode, setJoinCode] = useState(() => {
    try {
      return (new URLSearchParams(window.location.search).get('room') ?? '').toUpperCase().slice(0, 4);
    } catch { return ''; }
  });
  const [copied, setCopied] = useState<string | null>(null);
  const [fillAi, setFillAi] = useState(true);
  const [busy, setBusy] = useState(false);
  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      window.setTimeout(() => setCopied(null), 1600);
    } catch { setCopied(null); }
  };
  const wrap = (fn: () => void) => () => {
    setBusy(true); fn(); window.setTimeout(() => setBusy(false), 1200);
  };

  if (!lobby) {
    return (
      <div className="pointer-events-auto w-full max-w-md landscape:max-w-[430px] mx-auto game-panel app-sheet flex flex-col max-h-full overflow-hidden animate-pop-in">
        <div className="flex items-center gap-2 px-4 pt-3 pb-2 landscape:px-3 landscape:pt-2 shrink-0">
          <h2 className="app-title text-[19px] landscape:text-[17px]">連線對戰</h2>
          <span className="app-chip bg-[#FFB800]/18 text-[#92400E]">跟朋友一起玩</span>
          <div className="flex-1" />
          <button type="button" onClick={onBack} className="app-pill-btn min-h-[32px] px-3 text-[12.5px] bg-[rgba(23,37,84,0.07)] text-[#172554]">返回</button>
        </div>
        <div className="flex flex-col gap-2.5 landscape:gap-1.5 px-4 pb-3 landscape:px-3 landscape:pb-2 overflow-y-auto no-scrollbar landscape:overflow-hidden">
          <p className="app-subtitle px-1">你是「{myName}」，用主畫面 P1 的名字、顏色和衣服。朋友用自己的手機輸入房間碼加入。</p>
          <button type="button" disabled={busy} onClick={wrap(onCreateRoom)} className="game-btn game-btn-coral w-full min-h-[52px] rounded-[16px] font-display text-[17px] font-extrabold disabled:opacity-50">開房間（我是房主）</button>
          <div className="app-section-label text-center">或加入朋友的房間</div>
          <div className="flex gap-2">
            <input value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 4))} placeholder="房間碼" autoCapitalize="characters" autoCorrect="off" className="app-input flex-1 min-w-0 min-h-[52px] px-3 text-center font-display text-[22px] tracking-[0.35em] uppercase" />
            <button type="button" disabled={busy || joinCode.length !== 4} onClick={wrap(() => onJoinRoom(joinCode))} className="game-btn game-btn-sky min-h-[52px] px-6 rounded-[16px] font-display text-[17px] font-extrabold disabled:opacity-40">加入</button>
          </div>
          <p className="text-[11px] font-bold leading-relaxed px-1" style={{ color: 'var(--ink-3)' }}>房主手機要保持遊戲開啟，關掉房間就散了。小遊戲以房主畫面和分數為準，你的搖桿操作會同步過去。</p>
        </div>
      </div>
    );
  }

  const me = lobby.players[lobby.mySlot];
  const myReady = lobby.mySlot === 0 || !!lobby.readySlots?.[lobby.mySlot];
  const card = 'pointer-events-auto game-panel rounded-[18px] shadow-[0_10px_28px_rgba(15,23,42,0.18)]';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 animate-pop-in">
      {/* Room code: small top-left card (below the cyparty logo) */}
      <div className={`${card} absolute left-[max(0.6rem,env(safe-area-inset-left))] top-[max(3.55rem,calc(env(safe-area-inset-top)+3.2rem))] px-2.5 py-1.5 flex items-center gap-2`}>
        <div className="leading-none">
          <div className="text-[9px] font-extrabold tracking-[0.14em]" style={{ color: 'var(--ink-3)' }}>房間碼 · {lobby.role === 'host' ? '房主' : '已加入'}</div>
          <div className="font-display text-[20px] font-extrabold tracking-[0.24em] text-[#172554]">{lobby.roomCode}</div>
        </div>
        <button type="button" onClick={() => void copyText('code', lobby.roomCode)} className="app-pill-btn min-h-[30px] px-2.5 text-[11.5px] bg-[rgba(23,37,84,0.08)] text-[#172554]">{copied === 'code' ? '已複製 ✓' : '複製碼'}</button>
        <button type="button" onClick={() => void copyText('link', `${window.location.origin}${window.location.pathname}?room=${lobby.roomCode}`)} className="app-pill-btn min-h-[30px] px-2.5 text-[11.5px] bg-[#172554] text-white">{copied === 'link' ? '已複製 ✓' : '邀請連結'}</button>
      </div>

      {/* Players: small top-right card */}
      <div className={`${card} absolute right-[max(0.6rem,env(safe-area-inset-right))] top-[max(0.55rem,env(safe-area-inset-top))] px-2 py-1.5 w-[min(318px,46vw)]`}>
        <div className="flex items-center gap-1.5 px-0.5 pb-1">
          <span className={`w-2 h-2 rounded-full ${lobby.status === 'disconnected' ? 'bg-[#FF2E54]' : 'bg-[#0AC470]'}`} />
          <span className="text-[11px] font-extrabold text-[#172554]">玩家 {lobby.players.length}/4 · {STATUS_TEXT[lobby.status]}</span>
          <div className="flex-1" />
          <button type="button" onClick={onLeave} className="app-pill-btn min-h-[26px] px-2.5 text-[11px] bg-[rgba(23,37,84,0.08)] text-[#172554]">離開</button>
        </div>
        <div className="grid grid-cols-2 gap-1">
          {[0, 1, 2, 3].map((idx) => {
            const p = lobby.players[idx];
            if (!p) {
              return (
                <div key={idx} className="flex items-center gap-1.5 rounded-[12px] border border-dashed border-[rgba(23,37,84,0.18)] px-1.5 min-h-[30px]">
                  <span className="text-[10px] font-extrabold" style={{ color: 'var(--ink-3)' }}>P{idx + 1}</span>
                  <span className="text-[11px] font-bold truncate" style={{ color: 'var(--ink-3)' }}>等待加入…</span>
                </div>
              );
            }
            const ready = idx === 0 || !!lobby.readySlots?.[idx];
            return (
              <div key={p.id} className="flex items-center gap-1.5 rounded-[12px] bg-white/75 px-1.5 min-h-[30px] min-w-0">
                <PlayerBadgeAvatar colorHex={p.colorHex} hatId={p.cosmeticIds.hatId} slotNumber={idx + 1} className="w-6 h-6 shrink-0" />
                <span className="flex-1 min-w-0 truncate text-[12px] font-extrabold text-[#172554]">
                  {p.name}{idx === lobby.mySlot ? '（你）' : ''}{idx === 0 ? ' 👑' : ''}
                </span>
                <span className={`text-[10px] font-extrabold shrink-0 ${ready ? 'text-[#0A8A54]' : ''}`} style={ready ? undefined : { color: 'var(--ink-3)' }}>{ready ? '✓' : '…'}</span>
                {lobby.role === 'host' && idx > 0 && onKick && (
                  <button type="button" aria-label={`踢出 ${p.name}`} onClick={() => onKick(idx)} className="w-5 h-5 shrink-0 text-[13px] font-extrabold text-[#9F1239]">×</button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {lobby.notice && (
        <div className="pointer-events-auto absolute left-1/2 -translate-x-1/2 top-[max(0.55rem,env(safe-area-inset-top))] max-w-[42vw] rounded-full bg-[#FF2E54]/90 px-3 py-1.5 text-[12px] font-extrabold text-white shadow">{lobby.notice}</div>
      )}

      {/* Bottom compact control bar: identity, map, interactions, start */}
      <div className={`${card} absolute left-1/2 -translate-x-1/2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] w-[min(828px,calc(100vw-0.75rem))] px-2.5 py-2 flex flex-col gap-1.5`}>
        <div className="flex items-center gap-1.5 min-w-0">
          <input
            key={me?.name ?? ''}
            defaultValue={me?.name ?? ''}
            maxLength={12}
            aria-label="我的名字"
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (v && v !== me?.name) onUpdateMyConfig?.({ name: v });
            }}
            className="app-input w-[104px] shrink-0 min-h-[32px] px-2 text-[13px]"
          />
          <div className="flex items-center gap-1 shrink-0">
            {PLAYER_COLORS.map((c) => {
              const mine = me?.colorId === c.id;
              const taken = lobby.players.some((pl, idx) => idx !== lobby.mySlot && pl.colorId === c.id);
              return (
                <button key={c.id} type="button" disabled={taken} title={taken ? `${c.name}（有人用了）` : c.name}
                  onClick={() => onUpdateMyConfig?.({ colorId: c.id })}
                  className={`app-selectable w-6 h-6 rounded-full disabled:opacity-20 ${mine ? 'ring-[2.5px] ring-[#172554] ring-offset-1 ring-offset-white scale-110' : 'border-2 border-white shadow'}`}
                  style={{ backgroundColor: c.hex }} />
              );
            })}
          </div>
          <div className="flex gap-1 flex-1 min-w-0">
            {BoardRegistry.getAllBoards().map((board) => {
              const selected = (lobby.boardId ?? 'sunny-candy-island') === board.id;
              return (
                <button key={board.id} type="button" disabled={lobby.role !== 'host'} onClick={() => onSelectBoard?.(board.id)}
                  className={`app-pill-btn flex-1 min-w-0 min-h-[32px] px-1 text-[11px] whitespace-nowrap overflow-hidden ${selected ? 'bg-[#FF2E54] text-white shadow-[0_4px_14px_rgba(255,46,84,0.35)]' : 'bg-white/85 text-[#172554] border border-[rgba(23,37,84,0.1)] disabled:opacity-70'}`}>
                  {board.name}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="flex gap-1 shrink-0">
            {INTERACTIONS.map((item) => (
              <button key={item.kind} type="button" onClick={() => onInteract?.(item.kind)}
                className="app-pill-btn min-h-[34px] px-2 text-[11.5px] whitespace-nowrap bg-white text-[#172554] border border-[rgba(23,37,84,0.1)] shadow-sm active:scale-95">
                {item.label}
              </button>
            ))}
          </div>
          <span className="hidden lg:block text-[10.5px] font-bold whitespace-nowrap" style={{ color: 'var(--ink-3)' }}>點家具/角色也有反應 · 聊天打「跳舞」「愛心」會連動</span>
          <div className="flex-1" />
          {lobby.role === 'host' ? (
            <>
              <button type="button" role="switch" aria-checked={fillAi} onClick={() => setFillAi(!fillAi)} className="flex items-center gap-1.5 shrink-0">
                <span className={`relative w-[38px] h-[23px] rounded-full transition-colors ${fillAi ? 'bg-[#0AC470]' : 'bg-[rgba(23,37,84,0.2)]'}`}>
                  <span className={`absolute top-[2px] w-[19px] h-[19px] rounded-full bg-white shadow transition-all ${fillAi ? 'left-[17px]' : 'left-[2px]'}`} />
                </span>
                <span className="text-[11px] font-extrabold leading-tight text-left" style={{ color: 'var(--ink-2)' }}>AI 補滿</span>
              </button>
              <button type="button" disabled={lobby.players.length < 2 || lobby.status !== 'waiting'} onClick={() => onStartGame(fillAi)}
                className="game-btn game-btn-coral shrink-0 min-w-[150px] min-h-[40px] rounded-[14px] px-3 font-display text-[15px] whitespace-nowrap font-extrabold disabled:opacity-40">
                {lobby.players.length < 2 ? '至少要 2 人才能開始' : '開始遊戲'}
              </button>
            </>
          ) : (
            <button type="button" onClick={onToggleReady}
              className={`game-btn shrink-0 min-w-[150px] min-h-[40px] rounded-[14px] px-3 font-display text-[15px] whitespace-nowrap font-extrabold ${myReady ? 'game-btn-mint' : 'game-btn-cream'}`}>
              {myReady ? '已準備 ✓ 等房主開始' : '我準備好了'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
