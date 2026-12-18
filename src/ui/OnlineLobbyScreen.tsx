import { useState } from 'react';
import type { PlayerConfig } from '../players/types';
import { CHARACTER_PRESETS, PLAYER_COLORS } from '../players/PlayerManager';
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
  onUpdateMyConfig?: (patch: { name?: string; colorId?: string; characterId?: string }) => void;
  onSelectBoard?: (boardId: string) => void;
  onKick?: (slot: number) => void;
  onLeave: () => void;
  onBack: () => void;
}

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

  return (
    <div className="pointer-events-auto w-full max-w-md mx-auto game-panel rounded-[28px] p-4 sm:p-5 max-h-full overflow-y-auto">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-xl font-extrabold text-[#172554]">連線對戰</h2>
        <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#FFB800]/20 text-[#92400E]">
          連線對戰
        </span>
      </div>
      <p className="mt-1 text-[13px] font-bold text-slate-600">
        你是「{myName}」（用主畫面 P1 的名字、顏色和衣服）。朋友用自己的手機輸入房間碼加入。
      </p>

      {lobby?.notice && (
        <div className="mt-3 rounded-2xl bg-[#FF2E54]/10 border border-[#FF2E54]/30 px-3 py-2 text-[13px] font-extrabold text-[#9F1239]">
          {lobby.notice}
        </div>
      )}

      {!lobby && (
        <div className="mt-4 flex flex-col gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={wrap(onCreateRoom)}
            className="w-full min-h-[52px] rounded-2xl bg-[#FF2E54] text-white font-display text-lg font-extrabold shadow-lg active:scale-[0.98] disabled:opacity-50"
          >
            開房間（我是房主）
          </button>
          <div className="flex items-center gap-2">
            <div className="flex-1 h-px bg-slate-300/70" />
            <span className="text-xs font-extrabold text-slate-500">或加入朋友的房間</span>
            <div className="flex-1 h-px bg-slate-300/70" />
          </div>
          <div className="flex gap-2">
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 4))}
              placeholder="房間碼"
              autoCapitalize="characters"
              autoCorrect="off"
              className="flex-1 min-w-0 min-h-[52px] rounded-2xl border-2 border-slate-300 bg-white px-3 text-center font-display text-2xl font-extrabold tracking-[0.3em] text-[#172554] uppercase outline-none focus:border-[#1689FF]"
            />
            <button
              type="button"
              disabled={busy || joinCode.length !== 4}
              onClick={wrap(() => onJoinRoom(joinCode))}
              className="min-h-[52px] px-5 rounded-2xl bg-[#1689FF] text-white font-display text-lg font-extrabold shadow-lg active:scale-[0.98] disabled:opacity-40"
            >
              加入
            </button>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="w-full min-h-[44px] rounded-2xl bg-white/80 text-[#172554] font-extrabold active:scale-[0.98]"
          >
            返回主畫面
          </button>
          <p className="text-[11px] font-bold text-slate-500 leading-relaxed">
            房主手機要保持遊戲開啟，關掉房間就散了。小遊戲目前以房主畫面和分數為準，你的搖桿操作會同步過去。
          </p>
        </div>
      )}

      {lobby && (
        <div className="mt-4 flex flex-col gap-3">
          <div className="rounded-2xl bg-[#172554] px-4 py-3 text-center">
            <div className="text-[11px] font-extrabold text-white/70">房間碼（告訴朋友）</div>
            <div className="font-display text-4xl font-extrabold tracking-[0.35em] text-white">
              {lobby.roomCode}
            </div>
            <div className="mt-2 flex justify-center gap-2">
              <button type="button" onClick={() => void copyText('code', lobby.roomCode)}
                className="min-h-[36px] px-3 rounded-xl bg-white/15 text-white text-[12px] font-extrabold active:scale-[0.97]">
                {copied === 'code' ? '已複製房間碼' : '複製房間碼'}
              </button>
              <button type="button"
                onClick={() => void copyText('link', `${window.location.origin}${window.location.pathname}?room=${lobby.roomCode}`)}
                className="min-h-[36px] px-3 rounded-xl bg-white/15 text-white text-[12px] font-extrabold active:scale-[0.97]">
                {copied === 'link' ? '已複製連結' : '複製邀請連結'}
              </button>
            </div>
            <div className="text-[11px] font-bold text-white/70">
              {lobby.role === 'host' ? '你是房主' : '已加入房間'} ·{' '}
              {lobby.status === 'connecting'
                ? '連線中…'
                : lobby.status === 'disconnected'
                  ? '已斷線'
                  : '等待開始'}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            {lobby.players.map((p, idx) => (
              <div
                key={p.id}
                className="flex items-center gap-3 rounded-2xl bg-white/85 px-3 py-2 shadow-sm"
              >
                <PlayerBadgeAvatar
                  colorHex={p.colorHex}
                  hatId={p.cosmeticIds.hatId}
                  slotNumber={idx + 1}
                  className="w-9 h-9 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="font-extrabold text-[#172554] truncate">
                    P{idx + 1} {p.name}
                    {idx === lobby.mySlot && (
                      <span className="ml-2 text-[11px] px-1.5 py-0.5 rounded-full bg-[#0AC470]/15 text-[#065F46]">
                        你
                      </span>
                    )}
                    {idx === 0 && (
                      <span className="ml-1 text-[11px] px-1.5 py-0.5 rounded-full bg-[#FFB800]/20 text-[#92400E]">
                        房主
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-bold text-slate-500">
                    {['左下角', '右下角', '左上角', '右上角'][idx] ?? ''}搖桿位置
                  </div>
                </div>
                <span className={`text-[11px] px-1.5 py-0.5 rounded-full font-extrabold shrink-0 ${idx === 0 || lobby.readySlots?.[idx] ? 'bg-[#0AC470]/15 text-[#065F46]' : 'bg-slate-200/70 text-slate-500'}`}>
                  {idx === 0 || lobby.readySlots?.[idx] ? '已準備' : '未準備'}
                </span>
                {lobby.role === 'host' && idx > 0 && onKick && (
                  <button type="button" onClick={() => onKick(idx)}
                    className="min-h-[32px] px-2 rounded-lg bg-[#FF2E54]/10 text-[#9F1239] text-[11px] font-extrabold shrink-0 active:scale-[0.97]">
                    踢出
                  </button>
                )}
                <span
                  className="w-4 h-4 rounded-full shrink-0 border-2 border-white shadow"
                  style={{ backgroundColor: p.colorHex }}
                />
              </div>
            ))}
            {lobby.players.length < 4 && (
              <div className="rounded-2xl border-2 border-dashed border-slate-300 px-3 py-2 text-center text-[13px] font-bold text-slate-500">
                等待朋友加入…（{lobby.players.length}/4）
              </div>
            )}
          </div>

          {/* My appearance + map (host picks map, everyone picks own look) */}
          <div className="rounded-2xl bg-white/85 px-3 py-3 shadow-sm flex flex-col gap-2.5">
            <div className="text-[13px] font-extrabold text-[#172554]">我的角色</div>
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-extrabold text-slate-500 w-10 shrink-0">名字</span>
              <input
                key={lobby.players[lobby.mySlot]?.name ?? ''}
                defaultValue={lobby.players[lobby.mySlot]?.name ?? ''}
                maxLength={12}
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  if (v && v !== lobby.players[lobby.mySlot]?.name) {
                    onUpdateMyConfig?.({ name: v });
                  }
                }}
                className="flex-1 min-w-0 min-h-[40px] rounded-xl border-2 border-slate-200 bg-white px-2.5 font-extrabold text-[#172554] outline-none focus:border-[#1689FF]"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-extrabold text-slate-500 w-10 shrink-0">顏色</span>
              <div className="flex flex-wrap gap-1.5">
                {PLAYER_COLORS.map((c) => {
                  const mine = lobby.players[lobby.mySlot]?.colorId === c.id;
                  const taken = lobby.players.some(
                    (pl, idx) => idx !== lobby.mySlot && pl.colorId === c.id,
                  );
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={taken}
                      title={taken ? `${c.name}（有人用了）` : c.name}
                      onClick={() => onUpdateMyConfig?.({ colorId: c.id })}
                      className={`w-9 h-9 rounded-full border-[3px] active:scale-95 disabled:opacity-25 ${
                        mine ? 'border-[#172554] scale-110' : 'border-white shadow'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  );
                })}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-extrabold text-slate-500 w-10 shrink-0">造型</span>
              <div className="flex flex-wrap gap-1.5">
                {CHARACTER_PRESETS.map((preset) => {
                  const mine = lobby.players[lobby.mySlot]?.characterId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onUpdateMyConfig?.({ characterId: preset.id })}
                      className={`min-h-[36px] px-2.5 rounded-xl text-[12px] font-extrabold active:scale-[0.97] ${
                        mine
                          ? 'bg-[#172554] text-white'
                          : 'bg-slate-100 text-[#172554]'
                      }`}
                    >
                      {preset.name}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-[12px] font-extrabold text-slate-500 w-10 shrink-0 pt-2">地圖</span>
              <div className="flex flex-wrap gap-1.5">
                {BoardRegistry.getAllBoards().map((board) => {
                  const selected = (lobby.boardId ?? 'sunny-candy-island') === board.id;
                  return (
                    <button
                      key={board.id}
                      type="button"
                      disabled={lobby.role !== 'host'}
                      onClick={() => onSelectBoard?.(board.id)}
                      className={`min-h-[36px] px-2.5 rounded-xl text-[12px] font-extrabold active:scale-[0.97] disabled:active:scale-100 ${
                        selected
                          ? 'bg-[#FF2E54] text-white'
                          : 'bg-slate-100 text-[#172554] disabled:opacity-60'
                      }`}
                    >
                      {board.name}
                    </button>
                  );
                })}
              </div>
            </div>
            {lobby.role !== 'host' && (
              <div className="text-[11px] font-bold text-slate-500">地圖由房主選擇，選好會同步顯示在這裡。</div>
            )}
          </div>

          {lobby.role === 'host' ? (
            <>
              <label className="flex items-center gap-2 rounded-2xl bg-white/70 px-3 py-2 text-[13px] font-extrabold text-[#172554]">
                <input
                  type="checkbox"
                  checked={fillAi}
                  onChange={(e) => setFillAi(e.target.checked)}
                  className="w-5 h-5 accent-[#FF2E54]"
                />
                不足 4 人用 AI 補滿
              </label>
              <button
                type="button"
                disabled={lobby.players.length < 2 || lobby.status !== 'waiting'}
                onClick={() => onStartGame(fillAi)}
                className="w-full min-h-[52px] rounded-2xl bg-[#FF2E54] text-white font-display text-lg font-extrabold shadow-lg active:scale-[0.98] disabled:opacity-40"
              >
                {lobby.players.length < 2 ? '至少要 2 人才能開始' : '開始遊戲'}
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={onToggleReady}
                className={`w-full min-h-[52px] rounded-2xl font-display text-lg font-extrabold shadow-lg active:scale-[0.98] ${lobby.readySlots?.[lobby.mySlot] ? 'bg-[#0AC470] text-white' : 'bg-white text-[#172554]'}`}>
                {lobby.readySlots?.[lobby.mySlot] ? '已準備（點我取消）' : '我準備好了'}
              </button>
              <div className="rounded-2xl bg-white/70 px-3 py-3 text-center text-[13px] font-extrabold text-[#172554]">
                等房主開始遊戲…
              </div>
            </>
          )}
          <button
            type="button"
            onClick={onLeave}
            className="w-full min-h-[44px] rounded-2xl bg-white/80 text-[#9F1239] font-extrabold active:scale-[0.98]"
          >
            離開房間
          </button>
        </div>
      )}
    </div>
  );
}
