import { useState } from 'react';
import type { PlayerConfig } from '../players/types';
import { PLAYER_COLORS } from '../players/PlayerManager';
import { BoardRegistry } from '../board/BoardRegistry';
import { PlayerBadgeAvatar } from './GameIcons';

export interface OnlineLobbyState {
  role: 'host' | 'guest';
  roomCode: string;
  mySlot: number;
  /** Human players currently in the room, in slot order. */
  players: PlayerConfig[];
  status: 'connecting' | 'waiting' | 'starting' | 'disconnected';
  notice: string | null;
  /** Ready flag per slot (host counts as ready). */
  readySlots?: boolean[];
  /** Host-selected map, synced to everyone in the lobby. */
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
  onLeave: () => void;
  onBack: () => void;
}

const STATUS_TEXT: Record<OnlineLobbyState['status'], string> = {
  connecting: '連線中…',
  waiting: '等待開始',
  starting: '開始中…',
  disconnected: '已斷線',
};

export function OnlineLobbyScreen({
  lobby,
  myName,
  onCreateRoom,
  onJoinRoom,
  onStartGame,
  onToggleReady,
  onUpdateMyConfig,
  onSelectBoard,
  onKick,
  onLeave,
  onBack,
}: OnlineLobbyScreenProps) {
  const [joinCode, setJoinCode] = useState(() => {
    try {
      return (new URLSearchParams(window.location.search).get('room') ?? '')
        .toUpperCase().slice(0, 4);
    } catch { return ''; }
  });
  const [copied, setCopied] = useState<string | null>(null);
  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      window.setTimeout(() => setCopied(null), 1600);
    } catch { setCopied(null); }
  };
  const [fillAi, setFillAi] = useState(true);
  const [busy, setBusy] = useState(false);

  const wrap = (fn: () => void) => () => {
    setBusy(true);
    fn();
    window.setTimeout(() => setBusy(false), 1200);
  };

  const me = lobby?.players[lobby.mySlot];
  const myReady = lobby ? lobby.mySlot === 0 || !!lobby.readySlots?.[lobby.mySlot] : false;

  return (
    <div className="pointer-events-auto w-full max-w-md landscape:max-w-[430px] mx-auto game-panel app-sheet flex flex-col max-h-full overflow-hidden animate-pop-in">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 pt-3 pb-2 landscape:px-3 landscape:pt-2 landscape:pb-1 shrink-0">
        <h2 className="app-title text-[19px] landscape:text-[17px]">連線對戰</h2>
        {lobby ? (
          <span className={`app-chip ${lobby.status === 'disconnected' ? 'bg-[#FF2E54]/12 text-[#9F1239]' : 'bg-[#0AC470]/14 text-[#065F46]'}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${lobby.status === 'disconnected' ? 'bg-[#FF2E54]' : 'bg-[#0AC470]'}`} />
            {lobby.role === 'host' ? '房主' : '已加入'} · {STATUS_TEXT[lobby.status]}
          </span>
        ) : (
          <span className="app-chip bg-[#FFB800]/18 text-[#92400E]">跟朋友一起玩</span>
        )}
        <div className="flex-1" />
        <button
          type="button"
          onClick={lobby ? onLeave : onBack}
          className="app-pill-btn min-h-[32px] px-3 text-[12.5px] bg-[rgba(23,37,84,0.07)] text-[#172554]"
        >
          {lobby ? '離開' : '返回'}
        </button>
      </div>

      {lobby?.notice && (
        <div className="mx-4 mb-2 rounded-[14px] bg-[#FF2E54]/10 border border-[#FF2E54]/25 px-3 py-1.5 text-[12.5px] font-extrabold text-[#9F1239] shrink-0">
          {lobby.notice}
        </div>
      )}

      {/* Scrollable middle (fits one screen in landscape) */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pb-3 landscape:px-3 landscape:pb-1.5 landscape:overflow-hidden flex flex-col gap-2.5 landscape:gap-1.5">
        {!lobby && (
          <>
            <p className="app-subtitle px-1">
              你是「{myName}」，用主畫面 P1 的名字、顏色和衣服。朋友用自己的手機輸入房間碼加入。
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={wrap(onCreateRoom)}
              className="game-btn game-btn-coral w-full min-h-[52px] rounded-[16px] font-display text-[17px] font-extrabold disabled:opacity-50"
            >
              開房間（我是房主）
            </button>
            <div className="app-section-label text-center">或加入朋友的房間</div>
            <div className="flex gap-2">
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 4))}
                placeholder="房間碼"
                autoCapitalize="characters"
                autoCorrect="off"
                className="app-input flex-1 min-w-0 min-h-[52px] px-3 text-center font-display text-[22px] tracking-[0.35em] uppercase"
              />
              <button
                type="button"
                disabled={busy || joinCode.length !== 4}
                onClick={wrap(() => onJoinRoom(joinCode))}
                className="game-btn game-btn-sky min-h-[52px] px-6 rounded-[16px] font-display text-[17px] font-extrabold disabled:opacity-40"
              >
                加入
              </button>
            </div>
            <p className="text-[11px] font-bold leading-relaxed px-1" style={{ color: 'var(--ink-3)' }}>
              房主手機要保持遊戲開啟，關掉房間就散了。小遊戲以房主畫面和分數為準，你的搖桿操作會同步過去。
            </p>
          </>
        )}

        {lobby && (
          <>
            {/* Room code: one slim row */}
            <div className="app-group">
              <div className="app-row !min-h-[48px] landscape:!min-h-[38px] landscape:!py-1">
                <div className="min-w-0">
                  <div className="text-[10px] font-extrabold tracking-[0.12em]" style={{ color: 'var(--ink-3)' }}>房間碼</div>
                  <div className="font-display text-[22px] landscape:text-[18px] font-extrabold leading-none tracking-[0.28em] text-[#172554]">
                    {lobby.roomCode}
                  </div>
                </div>
                <div className="flex-1" />
                <button type="button" onClick={() => void copyText('code', lobby.roomCode)}
                  className="app-pill-btn min-h-[34px] px-3 text-[12px] bg-[rgba(23,37,84,0.07)] text-[#172554]">
                  {copied === 'code' ? '已複製 ✓' : '複製碼'}
                </button>
                <button type="button"
                  onClick={() => void copyText('link', `${window.location.origin}${window.location.pathname}?room=${lobby.roomCode}`)}
                  className="app-pill-btn min-h-[34px] px-3 text-[12px] bg-[#172554] text-white">
                  {copied === 'link' ? '已複製 ✓' : '邀請連結'}
                </button>
              </div>
            </div>

            {/* Seats: compact 2x2 */}
            <div>
              <div className="app-section-label mb-1 landscape:hidden">玩家 {lobby.players.length}/4</div>
              <div className="grid grid-cols-2 gap-1.5">
                {[0, 1, 2, 3].map((idx) => {
                  const p = lobby.players[idx];
                  if (!p) {
                    return (
                      <div key={idx} className="flex items-center gap-2 rounded-[16px] border-[1.5px] border-dashed border-[rgba(23,37,84,0.16)] px-2.5 min-h-[46px] landscape:min-h-[36px]">
                        <span className="w-7 h-7 rounded-full bg-[rgba(23,37,84,0.06)] flex items-center justify-center text-[11px] font-extrabold" style={{ color: 'var(--ink-3)' }}>
                          P{idx + 1}
                        </span>
                        <span className="text-[12px] font-bold" style={{ color: 'var(--ink-3)' }}>等待加入…</span>
                      </div>
                    );
                  }
                  const ready = idx === 0 || !!lobby.readySlots?.[idx];
                  return (
                    <div key={p.id} className="app-card !rounded-[16px] flex items-center gap-2 px-2.5 min-h-[46px] landscape:min-h-[36px]">
                      <PlayerBadgeAvatar colorHex={p.colorHex} hatId={p.cosmeticIds.hatId} slotNumber={idx + 1} className="w-8 h-8 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="text-[13.5px] font-extrabold text-[#172554] truncate leading-tight">
                          {p.name}
                          {idx === lobby.mySlot && <span className="ml-1 text-[10px] font-extrabold text-[#0A8A54]">你</span>}
                          {idx === 0 && <span className="ml-1 text-[10px] font-extrabold text-[#B45309]">房主</span>}
                        </div>
                        <div className={`text-[10.5px] font-extrabold leading-tight ${ready ? 'text-[#0A8A54]' : ''}`} style={ready ? undefined : { color: 'var(--ink-3)' }}>
                          {ready ? '已準備 ✓' : '未準備'}
                        </div>
                      </div>
                      <span className="w-3 h-3 rounded-full shrink-0 border-2 border-white shadow" style={{ backgroundColor: p.colorHex }} />
                      {lobby.role === 'host' && idx > 0 && onKick && (
                        <button type="button" aria-label={`踢出 ${p.name}`} onClick={() => onKick(idx)}
                          className="app-icon-btn w-6 h-6 text-[13px] font-extrabold !text-[#9F1239] shrink-0">
                          ×
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* My character */}
            <div>
              <div className="app-section-label mb-1 landscape:hidden">我的角色</div>
              <div className="app-group landscape:flex landscape:items-center">
                <div className="app-row !min-h-[44px] landscape:!min-h-[38px] landscape:flex-1 landscape:min-w-0 landscape:!py-1">
                  <span className="text-[12.5px] font-extrabold w-9 shrink-0 landscape:hidden" style={{ color: 'var(--ink-2)' }}>名字</span>
                  <input
                    key={me?.name ?? ''}
                    defaultValue={me?.name ?? ''}
                    maxLength={12}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v && v !== me?.name) onUpdateMyConfig?.({ name: v });
                    }}
                    className="app-input flex-1 min-w-0 min-h-[34px] px-2.5 text-[14px]"
                  />
                </div>
                <div className="app-row !min-h-[44px] landscape:!min-h-[38px] landscape:!py-1 landscape:!border-t-0">
                  <span className="text-[12.5px] font-extrabold w-9 shrink-0 landscape:hidden" style={{ color: 'var(--ink-2)' }}>顏色</span>
                  <div className="flex items-center gap-1.5 landscape:gap-1">
                    {PLAYER_COLORS.map((c) => {
                      const mine = me?.colorId === c.id;
                      const taken = lobby.players.some((pl, idx) => idx !== lobby.mySlot && pl.colorId === c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          disabled={taken}
                          title={taken ? `${c.name}（有人用了）` : c.name}
                          onClick={() => onUpdateMyConfig?.({ colorId: c.id })}
                          className={`app-selectable w-8 h-8 landscape:w-6 landscape:h-6 rounded-full disabled:opacity-20 ${mine ? 'ring-[2.5px] ring-[#172554] ring-offset-2 ring-offset-white scale-110' : 'border-2 border-white shadow'}`}
                          style={{ backgroundColor: c.hex }}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Map */}
            <div>
              <div className="app-section-label mb-1 landscape:hidden">
                地圖{lobby.role !== 'host' && <span className="normal-case tracking-normal">（房主選擇）</span>}
              </div>
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4 landscape:mx-0 landscape:px-0 landscape:overflow-visible landscape:gap-1">
                {BoardRegistry.getAllBoards().map((board) => {
                  const selected = (lobby.boardId ?? 'sunny-candy-island') === board.id;
                  return (
                    <button
                      key={board.id}
                      type="button"
                      disabled={lobby.role !== 'host'}
                      onClick={() => onSelectBoard?.(board.id)}
                      className={`app-pill-btn shrink-0 min-h-[36px] landscape:min-h-[30px] px-3 landscape:px-1.5 text-[12.5px] landscape:text-[11px] landscape:flex-1 landscape:min-w-0 landscape:whitespace-nowrap ${selected ? 'bg-[#FF2E54] text-white shadow-[0_4px_14px_rgba(255,46,84,0.35)]' : 'bg-[rgba(255,255,255,0.85)] text-[#172554] border border-[rgba(23,37,84,0.1)] disabled:opacity-60'}`}
                    >
                      {board.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Fixed footer CTA */}
      {lobby && (
        <div className="app-footer-bar shrink-0 px-4 pt-2.5 pb-3 landscape:pt-1.5 landscape:pb-2" style={{ paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom))' }}>
          {lobby.role === 'host' ? (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                role="switch"
                aria-checked={fillAi}
                onClick={() => setFillAi(!fillAi)}
                className="flex items-center gap-1.5 shrink-0"
              >
                <span className={`relative w-[42px] h-[25px] rounded-full transition-colors duration-200 ${fillAi ? 'bg-[#0AC470]' : 'bg-[rgba(23,37,84,0.2)]'}`}>
                  <span className={`absolute top-[2px] w-[21px] h-[21px] rounded-full bg-white shadow transition-all duration-200 ${fillAi ? 'left-[19px]' : 'left-[2px]'}`} />
                </span>
                <span className="text-[11.5px] font-extrabold text-left leading-tight" style={{ color: 'var(--ink-2)' }}>
                  AI 補滿<br />4 人
                </span>
              </button>
              <button
                type="button"
                disabled={lobby.players.length < 2 || lobby.status !== 'waiting'}
                onClick={() => onStartGame(fillAi)}
                className="game-btn game-btn-coral flex-1 min-h-[50px] landscape:min-h-[42px] rounded-[16px] font-display text-[17px] font-extrabold disabled:opacity-40"
              >
                {lobby.players.length < 2 ? '至少要 2 人才能開始' : '開始遊戲'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onToggleReady}
              className={`game-btn w-full min-h-[50px] landscape:min-h-[42px] rounded-[16px] font-display text-[17px] font-extrabold ${myReady ? 'game-btn-mint' : 'game-btn-cream'}`}
            >
              {myReady ? '已準備 ✓ 等房主開始（點我取消）' : '我準備好了'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
