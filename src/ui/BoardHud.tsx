import { useEffect, useState } from 'react';
import type { MatchState } from '../core/MatchEngine';
import type { GameSettings } from '../core/types';
import { MatchEngine } from '../core/MatchEngine';
import { ItemSystem } from '../items/ItemSystem';
import { RankingService } from '../ranking/RankingService';
import {
  BackArrowIcon3D,
  BackpackIcon3D,
  CheckBadgeIcon3D,
  CloseXIcon3D,
  CoinIcon3D,
  DiceD10Icon3D,
  GearSettingsIcon3D,
  IslandMapIcon3D,
  ItemArtIcon,
  PlayerBadgeAvatar,
  RankMedalIcon,
  StarIcon3D,
} from './GameIcons';

interface BoardHudProps {
  match: MatchState;
  // Kept for caller compatibility; sound toggle lives in the settings page, not the HUD.
  sfxEnabled: boolean;
  stopButtonLocked: boolean;
  onToggleSfx: () => void;
  onStartDiceSpin: () => void;
  onStopDiceRoll: () => void;
  onConfirmDiceResult: () => void;
  onOpenItemBag: () => void;
  onExitBoard: () => void;
  settings?: GameSettings;
  onUpdateSettings?: (partial: Partial<GameSettings>) => void;
  /** Online: only this slot is controlled from this device. */
  localSlot?: number | null;
}

export function BoardHud({
  match,
  stopButtonLocked,
  onStartDiceSpin,
  onStopDiceRoll,
  onConfirmDiceResult,
  onOpenItemBag,
  onExitBoard,
  settings,
  onUpdateSettings,
  localSlot = null,
}: BoardHudProps) {
  const currentPlayer = MatchEngine.getCurrentPlayer(match);
  const turnOrderPlayer = MatchEngine.getTurnOrderPlayer(match);
  const displayedPlayer =
    match.phase === 'turn-order-roll' ? turnOrderPlayer : currentPlayer;

  const isHuman =
    currentPlayer.config.controlType === 'human' &&
    (localSlot === null || currentPlayer.config.slotIndex === localSlot);
  const isHumanWaitingRoll = match.phase === 'waiting-roll' && isHuman;
  const isHumanSpinning = match.phase === 'dice-spinning' && isHuman;
  const isHumanConfirmResult = match.phase === 'dice-result' && isHuman;

  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [starHintOpen, setStarHintOpen] = useState(false);

  const [visualTicker, setVisualTicker] = useState<number>(1);
  useEffect(() => {
    if (!isHumanSpinning) return;
    const timer = window.setInterval(() => {
      setVisualTicker((prev) => (prev % 10) + 1);
    }, 90);
    return () => window.clearInterval(timer);
  }, [isHumanSpinning]);

  useEffect(() => {
    if (!starHintOpen) return;
    const t = window.setTimeout(() => setStarHintOpen(false), 2600);
    return () => window.clearTimeout(t);
  }, [starHintOpen]);

  useEffect(() => {
    if (!isHumanSpinning && !isHumanConfirmResult) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'BUTTON')
      ) {
        return;
      }
      e.preventDefault();
      if (isHumanSpinning && !stopButtonLocked) {
        onStopDiceRoll();
      } else if (isHumanConfirmResult) {
        onConfirmDiceResult();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isHumanSpinning, isHumanConfirmResult, stopButtonLocked, onStopDiceRoll, onConfirmDiceResult]);

  const tileMap = new Map(match.board.tiles.map((t) => [t.id, t]));
  const starTileName = tileMap.get(match.activeStarTileId)?.name ?? '星星商店';
  const starPrice = MatchEngine.getEffectiveStarPrice(match, currentPlayer);
  const liveEntries = RankingService.computeLiveRankings(
    match.players,
    match.latestRankingSnapshot,
  );
  const rankEntryById = new Map(liveEntries.map((r) => [r.playerId, r]));

  // 'choosing-branch' excluded: the branch modal already shows remaining steps.
  const showStepCounter =
    (match.phase === 'rolling-dice' ||
      match.phase === 'dice-result' ||
      match.phase === 'moving') &&
    match.diceValues.length > 0;

  const focusedProfilePlayer = selectedProfileId
    ? match.players.find((p) => p.config.id === selectedProfileId) ?? match.players[0]
    : null;
  const focusedRankEntry = focusedProfilePlayer
    ? rankEntryById.get(focusedProfilePlayer.config.id) ?? null
    : null;

  return (
    <div className="relative z-10 w-full h-full pointer-events-none flex flex-col justify-between pt-safe pb-safe px-safe">
      {/* Compact Single-Row Top Bar (zero pill clutter) */}
      <header className="flex flex-wrap landscape:flex-nowrap items-center justify-between gap-2 landscape:gap-1.5">
        <div className="pointer-events-auto flex items-center gap-1.5 relative shrink-0">
          <div className="game-title-banner rounded-full px-3.5 landscape:px-3 py-1.5 min-h-[44px] flex items-center gap-1.5 text-white shrink-0">
            <span className="font-display text-sm font-extrabold tabular-nums whitespace-nowrap">
              {match.currentRound}/{match.totalRounds} 輪
            </span>
          </div>

          <button
            type="button"
            onClick={() => setStarHintOpen((prev) => !prev)}
            className="app-glass-chip app-selectable min-h-[44px] min-w-[44px] px-3 landscape:px-2.5 py-1.5 rounded-full flex items-center justify-center gap-1.5 text-sm font-extrabold text-[#422006] cursor-pointer shrink-0"
            aria-label={`星星商店：${starTileName}，${starPrice} 金幣`}
          >
            <StarIcon3D className="w-4 h-4 shrink-0" />
            <span className="tabular-nums">{starPrice}</span>
          </button>

          {starHintOpen && (
            <div className="absolute top-[calc(100%+0.5rem)] left-0 app-glass-chip animate-pop-in rounded-full pl-2.5 pr-3.5 py-2 text-[13px] font-extrabold text-[#172554] whitespace-nowrap max-w-[calc(100vw-1.5rem)] landscape:max-w-[50vw] flex items-center gap-1.5 z-20">
              <IslandMapIcon3D className="w-4 h-4 shrink-0" />
              <span className="truncate">{starTileName}</span>
            </div>
          )}
        </div>

        {/* Right: Clickable Player Standings + Menu */}
        <div className="pointer-events-auto flex flex-wrap landscape:flex-nowrap items-center justify-end gap-1.5 landscape:gap-1 flex-1 min-w-0">
          <div className="order-3 sm:order-none basis-full sm:basis-auto app-glass-chip min-h-[44px] px-1 landscape:px-0.5 py-0.5 rounded-full flex items-center justify-between sm:justify-start gap-0.5 min-w-0">
            {match.players.map((p, idx) => {
              const active = idx === match.currentPlayerIndex;
              const rankInfo = rankEntryById.get(p.config.id);
              const rankNum = rankInfo?.rank ?? idx + 1;
              const rankTag = rankInfo?.isTied ? `T${rankNum}` : `#${rankNum}`;
              const isInspecting = selectedProfileId === p.config.id;
              return (
                <button
                  key={p.config.id}
                  type="button"
                  onClick={() => {
                    setQuickMenuOpen(false);
                    setSelectedProfileId((prev) =>
                      prev === p.config.id ? null : p.config.id,
                    );
                  }}
                  aria-label={`查看 ${p.config.name} 詳細狀態（第 ${rankNum} 名）`}
                  className={`app-selectable flex items-center justify-center gap-1 landscape:gap-0.5 min-h-[44px] min-w-[44px] landscape:min-w-0 px-2 landscape:px-1.5 py-1 rounded-full cursor-pointer ${
                    isInspecting
                      ? 'bg-amber-100/90 ring-2 ring-inset ring-amber-400'
                      : active
                        ? 'bg-sky-100/90 ring-2 ring-inset ring-sky-400'
                        : 'hover:bg-white/70 opacity-90'
                  }`}
                >
                  <span
                    className={`text-[11px] font-black tabular-nums ${
                      rankNum === 1 ? 'text-amber-600' : 'text-[rgba(23,37,84,0.42)]'
                    }`}
                  >
                    {rankTag}
                  </span>
                  <PlayerBadgeAvatar
                    colorHex={p.config.colorHex}
                    hatId={p.config.cosmeticIds.hatId}
                    slotNumber={p.config.slotIndex + 1}
                    className="w-6 h-6 landscape:w-5 landscape:h-5 shrink-0"
                  />
                  <span className="text-[13px] font-extrabold text-[#172554] tabular-nums hidden sm:inline">
                    ★{p.stars}
                  </span>
                  <span className="text-[11px] font-extrabold text-amber-700 tabular-nums hidden lg:inline">
                    {p.coins}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedProfileId(null);
              setQuickMenuOpen((prev) => !prev);
            }}
            className="app-icon-btn min-h-[44px] min-w-[44px] cursor-pointer"
            aria-label="棋盤選單"
          >
            <GearSettingsIcon3D className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Expandable Player Detail & Live Rankings Popover */}
      {focusedProfilePlayer && focusedRankEntry && (
        <div className="pointer-events-auto self-end w-full max-w-[320px] game-panel animate-pop-in app-sheet p-3.5 landscape:p-3 z-20 max-h-[68dvh] overflow-y-auto flex flex-col gap-2.5 landscape:gap-2 landscape:fixed landscape:right-[max(0.75rem,env(safe-area-inset-right))] landscape:top-[calc(env(safe-area-inset-top)+3.4rem)] landscape:w-[min(520px,calc(100vw-6rem))] landscape:max-w-none landscape:max-h-[calc(100dvh-4.5rem)] landscape:overflow-hidden landscape:grid landscape:grid-cols-2 landscape:items-start">
          <div className="flex items-center justify-between shrink-0 landscape:col-span-2">
            <span className="app-title text-[15px]">玩家戰績檔案</span>
            <button
              type="button"
              onClick={() => setSelectedProfileId(null)}
              className="app-icon-btn w-11 h-11 shrink-0 cursor-pointer"
              aria-label="關閉玩家檔案"
            >
              <CloseXIcon3D className="w-4 h-4" />
            </button>
          </div>

          <div className="app-group overflow-y-auto max-h-[26dvh] landscape:max-h-none shrink-0" style={{ overflowY: 'auto' }}>
            {liveEntries.map((entry) => {
              const p = match.players.find((pl) => pl.config.id === entry.playerId);
              if (!p) return null;
              const isSelected = p.config.id === focusedProfilePlayer.config.id;
              return (
                <button
                  key={entry.playerId}
                  type="button"
                  onClick={() => setSelectedProfileId(entry.playerId)}
                  className={`app-row app-selectable w-full justify-between text-left cursor-pointer ${
                    isSelected ? 'bg-amber-100/80' : 'hover:bg-white/60'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <RankMedalIcon rank={entry.rank} className="w-5 h-5 shrink-0" />
                    <PlayerBadgeAvatar
                      colorHex={p.config.colorHex}
                      hatId={p.config.cosmeticIds.hatId}
                      slotNumber={p.config.slotIndex + 1}
                      className="w-6 h-6 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="text-[13px] font-extrabold text-[#172554] truncate">
                          {p.config.name}
                        </span>
                        {entry.isTied && (
                          <span className="app-chip bg-sky-100 text-[#1471e6] shrink-0">並列</span>
                        )}
                        {entry.rankChange !== 0 && (
                          <span
                            className={`text-[11px] font-extrabold tabular-nums shrink-0 ${
                              entry.rankChange > 0 ? 'text-emerald-600' : 'text-rose-500'
                            }`}
                          >
                            {entry.rankChange > 0 ? `↑${entry.rankChange}` : `↓${Math.abs(entry.rankChange)}`}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-bold text-[rgba(23,37,84,0.62)] truncate">
                        {RankingService.getLeaderGapSummary(entry)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-[13px] font-extrabold tabular-nums shrink-0">
                    <span className="flex items-center gap-0.5 text-amber-700">
                      <StarIcon3D className="w-3.5 h-3.5" />
                      {p.stars}
                    </span>
                    <span className="flex items-center gap-0.5 text-[#172554]">
                      <CoinIcon3D className="w-3.5 h-3.5" />
                      {p.coins}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="app-card p-3 space-y-2 text-[13px] font-bold text-[#172554]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: focusedProfilePlayer.config.colorHex }}
                />
                <span className="app-title text-[13px] truncate">
                  {focusedProfilePlayer.config.name}
                </span>
                <span className="app-chip bg-[rgba(23,37,84,0.08)] text-[rgba(23,37,84,0.62)] shrink-0">
                  {focusedProfilePlayer.controlType === 'ai'
                    ? `AI`
                    : '玩家'}
                </span>
              </div>
              <span className="text-[11px] font-bold text-[rgba(23,37,84,0.62)] truncate">
                {tileMap.get(focusedProfilePlayer.currentTileId)?.name ?? '起點'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-center tabular-nums">
              <div className="p-2 rounded-[14px] bg-white/85">
                <div className="app-section-label">步數</div>
                <div className="text-[15px] font-extrabold mt-0.5">
                  {focusedProfilePlayer.boardStats.totalSteps}
                </div>
              </div>
              <div className="p-2 rounded-[14px] bg-white/85">
                <div className="app-section-label">小遊戲</div>
                <div className="text-[15px] font-extrabold mt-0.5">
                  {focusedProfilePlayer.minigameStats.winsCount}/{focusedProfilePlayer.minigameStats.participatedCount}
                </div>
              </div>
              <div className="p-2 rounded-[14px] bg-white/85">
                <div className="app-section-label">收支</div>
                <div className="text-[15px] font-extrabold text-emerald-700 mt-0.5">
                  +{focusedProfilePlayer.economyStats.totalCoinsEarned}
                </div>
              </div>
            </div>

            {focusedProfilePlayer.inventory.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                {focusedProfilePlayer.inventory.map((id, i) => (
                  <span
                    key={`${id}-${i}`}
                    className="app-chip bg-white/85 border border-[rgba(23,37,84,0.09)]"
                  >
                    <ItemArtIcon itemId={id} className="w-3.5 h-3.5" />
                    <span>{ItemSystem.getById(id)?.name ?? id}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Compact Quick Menu Popover (Camera option removed per user request) */}
      {quickMenuOpen && (
        <div className="pointer-events-auto fixed z-40 right-[max(0.5rem,env(safe-area-inset-right))] top-[calc(env(safe-area-inset-top)+3.4rem)] w-[min(310px,calc(100vw-1rem))] game-panel animate-pop-in app-sheet p-2.5 landscape:p-2 space-y-1.5 landscape:space-y-1 max-h-[calc(100dvh-4.5rem)] overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="app-title text-[15px]">遊戲設定</span>
            <button type="button" onClick={() => setQuickMenuOpen(false)}
              className="app-icon-btn w-9 h-9 shrink-0 cursor-pointer" aria-label="關閉設定">
              <CloseXIcon3D className="w-4 h-4" />
            </button>
          </div>
          {settings && onUpdateSettings && (
            <>
              <label className="flex items-center gap-2 text-[13px] font-extrabold text-[#172554]">
                <span className="w-12 shrink-0">音量</span>
                <input type="range" min={0} max={1} step={0.05} value={settings.masterVolume}
                  onChange={(e)=>onUpdateSettings({masterVolume:Number(e.target.value)})}
                  className="flex-1 min-w-0 accent-[#FF2E54]" aria-label="主音量" />
                <span className="w-9 text-right tabular-nums">{Math.round(settings.masterVolume*100)}%</span>
              </label>
              <div className="grid grid-cols-4 gap-1">
                {([['音樂','bgmEnabled'],['音效','sfxEnabled'],['提示','showControlHints'],['震動','hapticsEnabled']] as const).map(([label,key])=>(
                  <button key={key} type="button" aria-pressed={settings[key]}
                    onClick={()=>onUpdateSettings({[key]:!settings[key]} as Partial<GameSettings>)}
                    className={`min-h-[32px] rounded-full text-[11px] px-0.5 whitespace-nowrap font-extrabold cursor-pointer ${settings[key]?'bg-emerald-500 text-white':'bg-white/80 text-[#172554] ring-1 ring-[rgba(23,37,84,0.12)]'}`}>
                    {label} {settings[key]?'開':'關'}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="w-12 shrink-0 text-[13px] font-extrabold text-[#172554]">畫質</span>
                <div className="app-seg flex-1">
                  {([['low','低'],['medium','中'],['high','高']] as const).map(([q,label])=>(
                    <button key={q} type="button" data-active={settings.graphicsQuality===q}
                      onClick={()=>onUpdateSettings({graphicsQuality:q,effectsQuality:q})}>{label}</button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-12 shrink-0 text-[13px] font-extrabold text-[#172554]">鏡頭</span>
                <div className="app-seg flex-1">
                  {([['off','不晃'],['subtle','輕微'],['normal','標準']] as const).map(([q,label])=>(
                    <button key={q} type="button" data-active={settings.cameraShake===q}
                      onClick={()=>onUpdateSettings({cameraShake:q})}>{label}</button>
                  ))}
                </div>
              </div>
            </>
          )}
          <button type="button" onClick={onExitBoard}
            className="game-btn game-btn-cream app-pill-btn w-full min-h-[34px] text-[13px] text-rose-600 cursor-pointer">
            <BackArrowIcon3D className="w-4 h-4" />
            <span>離開棋盤回大廳</span>
          </button>
        </div>
      )}

      {/* Bottom Control Dock */}
      {match.phase !== 'turn-order-roll' && (
        <footer className="flex items-end justify-between gap-2">
          <div className="flex flex-col gap-1.5 min-w-0 flex-1 sm:max-w-[300px]">
            {showStepCounter && (
              <div className="pointer-events-auto app-glass-dark inline-flex items-center gap-2 self-start pl-2.5 pr-1.5 py-1.5 rounded-full text-white text-[13px] font-extrabold tabular-nums">
                <div className="flex items-center gap-1">
                  {match.diceValues.map((val, idx) => (
                    <DiceD10Icon3D key={idx} value={String(val)} className="w-5 h-5 shrink-0" />
                  ))}
                </div>
                {match.diceBonus > 0 && (
                  <span className="text-violet-300">+{match.diceBonus}</span>
                )}
                <span className="px-2.5 py-0.5 rounded-full bg-[#FFD43B] text-[#422006] font-extrabold whitespace-nowrap">
                  {match.phase === 'dice-result'
                    ? `${match.totalRolledSteps} 步`
                    : `剩 ${match.remainingSteps} 步`}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                setSelectedProfileId((prev) =>
                  prev === displayedPlayer.config.id ? null : displayedPlayer.config.id,
                )
              }
              className="pointer-events-auto app-glass-chip app-selectable rounded-[20px] px-3 py-2 landscape:py-1.5 min-h-[54px] landscape:min-h-[48px] w-full flex items-center gap-2.5 text-left cursor-pointer min-w-0"
              style={{
                boxShadow: `0 12px 28px rgba(15,23,42,0.14), inset 3px 0 0 ${displayedPlayer.config.colorHex}`,
              }}
            >
              <PlayerBadgeAvatar
                colorHex={displayedPlayer.config.colorHex}
                hatId={displayedPlayer.config.cosmeticIds.hatId}
                slotNumber={displayedPlayer.config.slotIndex + 1}
                className="w-9 h-9 landscape:w-8 landscape:h-8 shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="app-title text-sm truncate">
                    {displayedPlayer.config.name}
                  </span>
                  {displayedPlayer.config.controlType === 'ai' && (
                    <span className="app-chip bg-sky-100 text-sky-700 shrink-0">AI</span>
                  )}
                  {rankEntryById.get(displayedPlayer.config.id) && (
                    <span className="app-chip bg-amber-100 text-amber-700 shrink-0 tabular-nums">
                      #{rankEntryById.get(displayedPlayer.config.id)!.rank}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-[13px] font-extrabold tabular-nums mt-0.5">
                  <span className="flex items-center gap-0.5 text-amber-700">
                    <StarIcon3D className="w-4 h-4" />
                    <span>{displayedPlayer.stars}</span>
                  </span>
                  <span className="flex items-center gap-0.5 text-[#172554]">
                    <CoinIcon3D className="w-4 h-4" />
                    <span>{displayedPlayer.coins}</span>
                  </span>
                  {displayedPlayer.activeEffects.diceMode === 'double' && (
                    <ItemArtIcon itemId="double-dice" className="w-4 h-4" />
                  )}
                  {displayedPlayer.activeEffects.diceMode === 'turbo-ten' && (
                    <ItemArtIcon itemId="turbo-ten-dice" className="w-4 h-4" />
                  )}
                  {displayedPlayer.activeEffects.dicePlus > 0 && (
                    <span className="text-[11px] text-violet-700">
                      +{displayedPlayer.activeEffects.dicePlus}
                    </span>
                  )}
                  {displayedPlayer.activeEffects.luckyClover && (
                    <ItemArtIcon itemId="lucky-clover" className="w-4 h-4" />
                  )}
                  {displayedPlayer.activeEffects.starDiscount && (
                    <ItemArtIcon itemId="star-discount-ticket" className="w-4 h-4" />
                  )}
                  {displayedPlayer.activeEffects.shield && (
                    <ItemArtIcon itemId="candy-shield" className="w-4 h-4" />
                  )}
                  {(displayedPlayer.activeEffects.precisionSteps ?? 0) > 0 && (
                    <span className="flex items-center gap-0.5 text-[11px] text-rose-700">
                      <ItemArtIcon itemId="precision-dice" className="w-4 h-4" />
                      {displayedPlayer.activeEffects.precisionSteps}步
                    </span>
                  )}
                  {displayedPlayer.activeEffects.doubleCoinTile && (
                    <ItemArtIcon itemId="double-coin-charm" className="w-4 h-4" />
                  )}
                </div>
              </div>
            </button>

            {match.lastNotice && !isHumanSpinning && match.phase !== 'battle-duel' && (
              <div className="pointer-events-auto app-glass-chip px-3.5 py-2 rounded-[14px] text-[13px] font-extrabold text-[#172554] leading-snug break-words line-clamp-2">
                {match.lastNotice.title}
              </div>
            )}
          </div>

          <div className="pointer-events-auto flex items-center justify-end gap-2 shrink-0">
            {isHumanWaitingRoll && (
              <>
                <button
                  type="button"
                  onClick={onOpenItemBag}
                  disabled={currentPlayer.inventory.length === 0}
                  aria-label={`開啟道具背包（${currentPlayer.inventory.length} 件）`}
                  className={`relative game-btn min-h-[48px] min-w-[48px] rounded-full flex items-center justify-center ${
                    currentPlayer.inventory.length > 0
                      ? 'game-btn-cream cursor-pointer'
                      : 'app-glass-chip text-[rgba(23,37,84,0.42)] cursor-not-allowed'
                  }`}
                >
                  <BackpackIcon3D className="w-6 h-6" />
                  {currentPlayer.inventory.length > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-[#FF2E54] text-white text-[11px] font-extrabold flex items-center justify-center border-2 border-white tabular-nums">
                      {currentPlayer.inventory.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onStartDiceSpin}
                  className="game-btn game-btn-coral app-pill-btn min-h-[54px] landscape:min-h-[48px] px-5 sm:px-6 font-display text-base cursor-pointer whitespace-nowrap"
                >
                  <DiceD10Icon3D
                    value={
                      currentPlayer.activeEffects.diceMode === 'double'
                        ? '×2'
                        : currentPlayer.activeEffects.diceMode === 'turbo-ten'
                          ? '6+'
                          : '10'
                    }
                    className="w-7 h-7"
                  />
                  <span>擲骰</span>
                </button>
              </>
            )}

            {isHumanSpinning && (
              <button
                type="button"
                disabled={stopButtonLocked}
                onClick={onStopDiceRoll}
                className={`game-btn game-btn-gold app-pill-btn min-h-[58px] landscape:min-h-[50px] px-7 font-display text-lg whitespace-nowrap ${
                  stopButtonLocked ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                }`}
              >
                <DiceD10Icon3D value={String(visualTicker)} className="w-8 h-8" />
                <span>按停</span>
              </button>
            )}

            {match.phase === 'rolling-dice' && (
              <div className="app-glass-chip px-3.5 py-2.5 rounded-full text-[13px] font-extrabold text-[#172554] flex items-center gap-1.5 whitespace-nowrap">
                <DiceD10Icon3D value="?" className="w-5 h-5" />
                <span>停骰中</span>
              </div>
            )}

            {isHumanConfirmResult && (
              <button
                type="button"
                onClick={onConfirmDiceResult}
                className="game-btn game-btn-mint app-pill-btn min-h-[54px] landscape:min-h-[48px] px-5 sm:px-6 font-display text-base cursor-pointer whitespace-nowrap"
              >
                <CheckBadgeIcon3D className="w-6 h-6" />
                <span>前進 {match.totalRolledSteps} 步</span>
              </button>
            )}
          </div>
        </footer>
      )}
    </div>
  );
}
