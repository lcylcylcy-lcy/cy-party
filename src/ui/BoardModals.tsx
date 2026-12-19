import { useEffect, useState } from 'react';
import { TILE_TYPE_META, type BranchPreviewOption } from '../board/types';
import { MatchEngine, type MatchState } from '../core/MatchEngine';
import { ITEM_CATEGORY_META, ItemSystem, type GameItemDefinition } from '../items/ItemSystem';
import { MINIGAME_REWARD_TIER_META } from '../party/PartyModeManager';
import { RankingService } from '../ranking/RankingService';
import {
  BackpackIcon3D,
  CheckBadgeIcon3D,
  CloseXIcon3D,
  CoinIcon3D,
  CompassSignpostIcon3D,
  DiceD10Icon3D,
  EventArtIcon,
  GamepadIcon3D,
  IslandMapIcon3D,
  ItemArtIcon,
  PlayBadgeIcon3D,
  PlayerBadgeAvatar,
  RankMedalIcon,
  ShopAwningIcon3D,
  SparkleMagicIcon3D,
  StarIcon3D,
  TileTypeIcon,
  TrophyIcon3D,
} from './GameIcons';

interface BoardModalsProps {
  match: MatchState;
  itemBagOpen: boolean;
  onCloseItemBag: () => void;
  onUseItem: (itemId: string, targetPlayerId?: string, precisionSteps?: number) => void;
  onResolveThiefShop: (action: 'coins' | 'star' | 'leave', targetPlayerId?: string) => void;
  onStartOrderRoll: () => void;
  onStartTurnOrderSpin: (playerId: string) => void;
  onStopTurnOrderRoll: (playerId: string) => void;
  turnOrderStoppingIds?: string[];
  onConfirmTurnOrder: () => void;
  onStartRoundTurns: () => void;
  onChooseBranch: (tileId: string) => void;
  onPreviewBranch?: (preview: BranchPreviewOption | null) => void;
  onDecideStarShop: (buy: boolean) => void;
  onBuyShopItem: (itemId: string) => void;
  onSkipShop: () => void;
  onChooseInteractiveEvent: (choiceId: string) => void;
  onAdvanceRoundResults: () => void;
  onAdvanceCeremonyStep: () => void;
  onFinalizeMatch: () => void;
  onPlayAgain: () => void;
  onExitToMenu: () => void;
  localSlot?: number | null;
}

export function BoardModals({
  match,
  itemBagOpen,
  onCloseItemBag,
  onUseItem,
  onResolveThiefShop,
  onStartOrderRoll,
  onStartTurnOrderSpin,
  onStopTurnOrderRoll,
  turnOrderStoppingIds = [],
  onConfirmTurnOrder,
  onStartRoundTurns,
  onChooseBranch,
  onPreviewBranch,
  onDecideStarShop,
  onBuyShopItem,
  onSkipShop,
  onChooseInteractiveEvent,
  onAdvanceRoundResults,
  onAdvanceCeremonyStep,
  onFinalizeMatch,
  onPlayAgain,
  onExitToMenu,
  localSlot = null,
}: BoardModalsProps) {
  const currentPlayer = MatchEngine.getCurrentPlayer(match);
  const isHuman =
    currentPlayer.config.controlType === 'human' &&
    (localSlot === null || currentPlayer.config.slotIndex === localSlot);
  const [focusedBranchId, setFocusedBranchId] = useState<string | null>(null);
  const [selectedBagIdx, setSelectedBagIdx] = useState<number>(0);
  const [selectedShopItemId, setSelectedShopItemId] = useState<string | null>(null);
  const [swapTargetId, setSwapTargetId] = useState<string | null>(null);
  const [precisionSteps, setPrecisionSteps] = useState<number>(3);
  const [thiefTargetId, setThiefTargetId] = useState<string | null>(null);
  const [orderTicker, setOrderTicker] = useState<number>(1);

  const hasAnyOrderSpinning =
    match.phase === 'turn-order-roll' && match.turnOrderSpinningIds.length > 0;

  useEffect(() => {
    if (!hasAnyOrderSpinning) return;
    const t = window.setInterval(() => {
      setOrderTicker((prev) => (prev % 10) + 1);
    }, 90);
    return () => window.clearInterval(t);
  }, [hasAnyOrderSpinning]);

  // -1. Party Intro Showcase Modal
  if (match.phase === 'party-intro') {
    const tierMeta = MINIGAME_REWARD_TIER_META[match.rules.minigameRewardTier];
    return (
      <div className="fixed inset-0 z-30 bg-slate-950/20 flex items-end justify-center px-safe pt-safe pb-safe pointer-events-auto">
        <div className="game-panel animate-pop-in app-sheet w-full max-w-[400px] p-4 landscape:p-3.5 text-center max-h-full overflow-y-auto landscape:overflow-hidden">
          <div className="inline-flex items-center gap-1.5 app-section-label">
            <IslandMapIcon3D className="w-4 h-4" />
            <span>{match.board.name}</span>
          </div>
          <h3 className="app-title text-2xl landscape:text-xl mt-1">派對開場
          </h3>

          <div className="mt-3 landscape:mt-2 grid grid-cols-4 gap-1.5 text-[13px] font-extrabold text-[#172554] tabular-nums">
            <div className="app-card py-2 landscape:py-1.5 px-1.5 flex flex-col items-center gap-0.5">
              <SparkleMagicIcon3D className="w-4 h-4" />
              <span>{match.rules.totalRounds} 輪</span>
            </div>
            <div className="app-card py-2 landscape:py-1.5 px-1.5 flex flex-col items-center gap-0.5">
              <CoinIcon3D className="w-4 h-4" />
              <span>{match.rules.startingCoins}</span>
            </div>
            <div className="app-card py-2 landscape:py-1.5 px-1.5 flex flex-col items-center gap-0.5">
              <StarIcon3D className="w-4 h-4" />
              <span>{match.rules.starPrice}</span>
            </div>
            <div className="app-card py-2 landscape:py-1.5 px-1.5 flex flex-col items-center gap-0.5">
              <GamepadIcon3D className="w-4 h-4" />
              <span>{tierMeta.label}</span>
            </div>
          </div>

          <div className="mt-3 landscape:mt-2 flex items-center justify-center gap-1.5 flex-wrap">
            {match.players.map((p) => (
              <div
                key={p.config.id}
                className="app-card flex items-center gap-1.5 px-2.5 py-1.5"
                style={{ boxShadow: `inset 3px 0 0 ${p.config.colorHex}` }}
              >
                <PlayerBadgeAvatar
                  colorHex={p.config.colorHex}
                  hatId={p.config.cosmeticIds.hatId}
                  slotNumber={p.config.slotIndex + 1}
                  className="w-6 h-6"
                />
                <span className="text-[13px] font-extrabold text-[#172554] max-w-[74px] truncate">
                  {p.config.name}
                </span>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={onStartOrderRoll}
            className="game-btn game-btn-coral app-pill-btn mt-3.5 landscape:mt-2.5 w-full min-h-[50px] landscape:min-h-[46px] font-display text-base cursor-pointer"
          >
            <DiceD10Icon3D value="10" className="w-6 h-6" />
            <span>決定出手順序</span>
          </button>
        </div>
      </div>
    );
  }

  // 0. Opening Turn-Order Dice Roll (Unobstructed 3D Lineup + N Side-by-Side Spin/Stop Buttons)
  if (match.phase === 'turn-order-roll') {
    const allRolled =
      match.players.every((p) => typeof match.turnOrderRolls[p.config.id] === 'number') &&
      turnOrderStoppingIds.length === 0;
    const rankOrderMap = new Map<string, number>();
    if (allRolled) {
      [...match.players]
        .sort(
          (a, b) =>
            (match.turnOrderRolls[b.config.id] ?? 0) - (match.turnOrderRolls[a.config.id] ?? 0),
        )
        .forEach((p, idx) => rankOrderMap.set(p.config.id, idx + 1));
    }

    const colClass =
      match.players.length <= 2
        ? 'grid-cols-2 max-w-md'
        : match.players.length === 3
          ? 'grid-cols-3 max-w-2xl'
          : 'grid-cols-4 max-w-3xl';

    return (
      <div className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between pt-safe pb-safe px-safe">
        <div className="flex justify-center pt-1 sm:pt-10">
          <div className="pointer-events-auto app-glass-chip rounded-full pl-3 pr-4 py-2 flex items-center gap-2">
            <DiceD10Icon3D value="10" className="w-5 h-5 shrink-0" />
            <span className="app-title text-[13px] sm:text-sm">
              {allRolled ? '順序確定' : '順序骰'}
            </span>
          </div>
        </div>

        <div className="w-full flex flex-col items-center gap-2.5">
          {allRolled && (
            <button
              type="button"
              onClick={onConfirmTurnOrder}
              className="pointer-events-auto game-btn game-btn-gold app-pill-btn animate-pop-in min-h-[50px] landscape:min-h-[46px] px-8 font-display text-base cursor-pointer"
            >
              <CheckBadgeIcon3D className="w-5 h-5" />
              <span>出發</span>
            </button>
          )}

          <div className={`pointer-events-auto w-full grid ${colClass} gap-1.5 sm:gap-2.5`}>
            {match.players.map((p, idx) => {
              const rolled = match.turnOrderRolls[p.config.id];
              const isRolled = typeof rolled === 'number';
              const isSpinning = match.turnOrderSpinningIds.includes(p.config.id);
              const isStopping = turnOrderStoppingIds.includes(p.config.id);
              const isHumanSlot =
                p.config.controlType === 'human' &&
                (localSlot === null || p.config.slotIndex === localSlot);
              const rankNum = rankOrderMap.get(p.config.id);

              return (
                <div
                  key={p.config.id}
                  className="game-panel rounded-[20px] p-2 flex flex-col items-center gap-1.5"
                  style={{ boxShadow: `inset 0 3px 0 ${p.config.colorHex}, 0 12px 26px rgba(15,23,42,0.12)` }}
                >
                  <div className="flex items-center gap-1 w-full justify-center min-w-0">
                    <PlayerBadgeAvatar
                      colorHex={p.config.colorHex}
                      hatId={p.config.cosmeticIds.hatId}
                      slotNumber={p.config.slotIndex + 1}
                      className="w-5 h-5 sm:w-6 sm:h-6 shrink-0"
                    />
                    <span className="text-[13px] font-extrabold text-[#172554] truncate">
                      {p.config.name}
                    </span>
                  </div>

                  {isRolled && !isStopping ? (
                    <div className="w-full min-h-[44px] rounded-[14px] bg-amber-50 flex items-center justify-center gap-1.5 px-1">
                      {rankNum && <RankMedalIcon rank={rankNum} className="w-4 h-4 shrink-0" />}
                      <DiceD10Icon3D value={String(rolled)} className="w-6 h-6 shrink-0" />
                    </div>
                  ) : isStopping ? (
                    <div className="w-full min-h-[44px] rounded-[14px] bg-amber-50 flex items-center justify-center gap-1 text-[13px] font-extrabold text-amber-800">
                      <DiceD10Icon3D value="?" className="w-5 h-5 shrink-0" />
                      <span>停骰</span>
                    </div>
                  ) : isHumanSlot ? (
                    isSpinning ? (
                      <button
                        type="button"
                        onClick={() => onStopTurnOrderRoll(p.config.id)}
                        className="game-btn game-btn-gold w-full min-h-[44px] rounded-[14px] font-display font-extrabold text-[13px] sm:text-sm flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <DiceD10Icon3D
                          value={String(((orderTicker + idx * 3) % 10) + 1)}
                          className="w-5 h-5 shrink-0"
                        />
                        <span>按停</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onStartTurnOrderSpin(p.config.id)}
                        className="game-btn game-btn-coral w-full min-h-[44px] rounded-[14px] font-display font-extrabold text-[13px] sm:text-sm flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <DiceD10Icon3D value="10" className="w-5 h-5 shrink-0" />
                        <span>擲骰</span>
                      </button>
                    )
                  ) : (
                    <div className="w-full min-h-[44px] rounded-[14px] bg-slate-100 flex items-center justify-center gap-1 text-[13px] font-extrabold text-[rgba(23,37,84,0.62)]">
                      <DiceD10Icon3D
                        value={
                          isSpinning
                            ? String(((orderTicker + idx * 3) % 10) + 1)
                            : '10'
                        }
                        className="w-5 h-5 shrink-0"
                      />
                      <span>
                        {isSpinning
                          ? '轉動'
                          : p.config.controlType === 'human'
                            ? '等待對方'
                            : 'AI'}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // 0.5 Round Start Modal
  if (match.phase === 'round-start') {
    const firstPlayer = match.players[0];
    return (
      <div className="fixed inset-0 z-30 bg-slate-950/20 flex items-end justify-center px-safe pt-safe pb-safe pointer-events-auto">
        <div className="game-panel animate-pop-in app-sheet w-full max-w-[340px] p-4 landscape:p-3.5 text-center max-h-full overflow-y-auto landscape:overflow-hidden">
          <div
            className="inline-flex items-center gap-1.5 app-section-label"
            style={{ color: match.roundThemeMeta.accentHex }}
          >
            <SparkleMagicIcon3D className="w-4 h-4" />
            <span>{match.roundThemeMeta.badge}</span>
          </div>
          <h3 className="app-title text-2xl landscape:text-xl mt-1.5 tabular-nums">
            第 {match.currentRound} / {match.totalRounds} 輪
          </h3>

          {firstPlayer && (
            <div className="mt-3 landscape:mt-2 app-card inline-flex items-center gap-2 px-4 py-2">
              <PlayerBadgeAvatar
                colorHex={firstPlayer.config.colorHex}
                hatId={firstPlayer.config.cosmeticIds.hatId}
                slotNumber={firstPlayer.config.slotIndex + 1}
                className="w-7 h-7"
              />
              <span className="text-[13px] font-extrabold text-[#172554]">
                {firstPlayer.config.name}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onStartRoundTurns}
            className="game-btn game-btn-coral app-pill-btn mt-3.5 landscape:mt-2.5 w-full min-h-[50px] landscape:min-h-[46px] font-display text-base cursor-pointer"
          >
            <PlayBadgeIcon3D className="w-5 h-5" />
            <span>開始本輪</span>
          </button>
        </div>
      </div>
    );
  }

  // 1. Item Bag Modal (keeps item descriptions per user rule)
  if (itemBagOpen && match.phase === 'waiting-roll' && isHuman) {
    const safeIdx = Math.min(selectedBagIdx, Math.max(0, currentPlayer.inventory.length - 1));
    const selectedItemId = currentPlayer.inventory[safeIdx] ?? null;
    const selectedDef = selectedItemId ? ItemSystem.getById(selectedItemId) : null;
    const selectedCheck = selectedDef
      ? ItemSystem.canUseItem(selectedDef.id, {
          usedItemThisTurn: match.usedItemThisTurn,
          hasDoubleDice: currentPlayer.activeEffects.diceMode === 'double',
          hasTurboTenDice: currentPlayer.activeEffects.diceMode === 'turbo-ten',
          hasLuckyClover: currentPlayer.activeEffects.luckyClover,
          hasStarDiscount: currentPlayer.activeEffects.starDiscount,
          opponentCount: Math.max(0, match.players.length - 1),
          hasShield: currentPlayer.activeEffects.shield === true,
          hasPrecisionDice: (currentPlayer.activeEffects.precisionSteps ?? 0) > 0,
          hasDoubleCoinTile: currentPlayer.activeEffects.doubleCoinTile === true,
          currentTileHasTrap: (match.bananaTraps ?? []).some(
            (t) => t.tileId === currentPlayer.currentTileId,
          ),
        })
      : { allowed: false, reason: '' };

    return (
      <div className="fixed inset-0 z-30 bg-slate-950/25 flex items-end justify-center px-safe pt-safe pb-safe pointer-events-auto">
        <div className="game-panel animate-pop-in app-sheet w-full max-w-[400px] landscape:max-w-[640px] p-4 landscape:p-3.5 max-h-full flex flex-col">
          <div className="flex items-center justify-between gap-2 shrink-0">
            <h3 className="app-title text-base sm:text-lg flex items-center gap-2">
              <BackpackIcon3D className="w-6 h-6" />
              <span>{currentPlayer.config.name} · 背包</span>
              <span className="text-[13px] font-extrabold text-[rgba(23,37,84,0.42)] tabular-nums">
                {currentPlayer.inventory.length}/3
              </span>
            </h3>
            <button
              type="button"
              onClick={onCloseItemBag}
              className="app-icon-btn min-h-[44px] min-w-[44px] cursor-pointer"
              aria-label="關閉道具袋"
            >
              <CloseXIcon3D className="w-5 h-5" />
            </button>
          </div>

          <div className="mt-3 landscape:mt-2 grid grid-cols-1 landscape:grid-cols-2 gap-2 overflow-y-auto landscape:overflow-hidden pr-0.5 landscape:pr-0 flex-1 min-h-0 content-start">
            {currentPlayer.inventory.length === 0 ? (
              <div className="app-card p-4 landscape:col-span-2 text-center app-subtitle">
                背包空白
              </div>
            ) : (
              currentPlayer.inventory.map((itemId, idx) => {
                const def = ItemSystem.getById(itemId);
                if (!def) return null;
                const isSelected = idx === safeIdx;
                const catMeta = ITEM_CATEGORY_META[def.category];
                const check = ItemSystem.canUseItem(def.id, {
                  usedItemThisTurn: match.usedItemThisTurn,
                  hasDoubleDice: currentPlayer.activeEffects.diceMode === 'double',
                  hasTurboTenDice: currentPlayer.activeEffects.diceMode === 'turbo-ten',
                  hasLuckyClover: currentPlayer.activeEffects.luckyClover,
                  hasStarDiscount: currentPlayer.activeEffects.starDiscount,
                  opponentCount: Math.max(0, match.players.length - 1),
                  hasShield: currentPlayer.activeEffects.shield === true,
                  hasPrecisionDice: (currentPlayer.activeEffects.precisionSteps ?? 0) > 0,
                  hasDoubleCoinTile: currentPlayer.activeEffects.doubleCoinTile === true,
                  currentTileHasTrap: (match.bananaTraps ?? []).some(
                    (t) => t.tileId === currentPlayer.currentTileId,
                  ),
                });

                return (
                  <button
                    key={`${itemId}-${idx}`}
                    type="button"
                    onClick={() => setSelectedBagIdx(idx)}
                    className={`app-selectable w-full text-left p-3 landscape:p-2.5 rounded-[20px] flex items-center justify-between gap-3 cursor-pointer ${
                      isSelected
                        ? 'bg-sky-50 ring-2 ring-inset ring-[#1689FF] shadow-md'
                        : 'app-card hover:ring-1 hover:ring-inset hover:ring-sky-300'
                    } ${!check.allowed ? 'opacity-70' : ''}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-11 h-11 landscape:w-10 landscape:h-10 rounded-[14px] bg-white flex items-center justify-center shrink-0 shadow-xs">
                        <ItemArtIcon itemId={itemId} className="w-8 h-8" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="app-title text-sm">{def.name}
                          </span>
                          <span className="app-chip bg-white/80" style={{ color: catMeta.color }}>
                            {def.categoryLabel}
                          </span>
                        </div>
                        <div className="app-subtitle mt-0.5 landscape:line-clamp-2">{def.effectSummary}
                        </div>
                      </div>
                    </div>
                    {isSelected && <CheckBadgeIcon3D className="w-6 h-6 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>

          {selectedDef && (
            <div className="app-footer-bar -mx-4 landscape:-mx-3.5 -mb-4 landscape:-mb-3.5 mt-3 px-4 landscape:px-3.5 pt-2.5 pb-4 landscape:pb-3.5 rounded-b-[28px] space-y-2 shrink-0">
              <div className="px-3 py-1.5 rounded-[14px] bg-white/70 app-subtitle">
                {selectedCheck.allowed
                  ? selectedDef.usageConditionText
                  : selectedCheck.reason}
              </div>
              {selectedDef.id === 'position-swap' && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[13px] font-extrabold text-[rgba(23,37,84,0.62)]">交換對象</span>
                  {match.players
                    .filter((pl) => pl.config.id !== currentPlayer.config.id)
                    .map((pl) => {
                      const isTarget =
                        (swapTargetId ??
                          [...match.players]
                            .filter((x) => x.config.id !== currentPlayer.config.id)
                            .sort((a, b) => b.stars - a.stars || b.coins - a.coins)[0]
                            ?.config.id) === pl.config.id;
                      return (
                        <button
                          key={pl.config.id}
                          type="button"
                          onClick={() => setSwapTargetId(pl.config.id)}
                          className={`app-selectable min-h-[44px] px-3 rounded-full text-[13px] font-extrabold flex items-center gap-1.5 cursor-pointer ${
                            isTarget
                              ? 'bg-pink-100 text-pink-900 ring-2 ring-inset ring-pink-400'
                              : 'app-card text-[rgba(23,37,84,0.62)]'
                          }`}
                        >
                          <PlayerBadgeAvatar
                            colorHex={pl.config.colorHex}
                            hatId={pl.config.cosmeticIds.hatId}
                            slotNumber={pl.config.slotIndex + 1}
                            className="w-5 h-5"
                          />
                          <span className="max-w-[80px] truncate">{pl.config.name}</span>
                          <StarIcon3D className="w-3.5 h-3.5" />
                          <span className="tabular-nums">{pl.stars}</span>
                        </button>
                      );
                    })}
                </div>
              )}
              {selectedDef.id === 'precision-dice' && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[13px] font-extrabold text-[rgba(23,37,84,0.62)]">指定步數</span>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPrecisionSteps(n)}
                      className={`app-selectable min-h-[44px] min-w-[44px] px-3 rounded-full text-sm font-extrabold tabular-nums cursor-pointer ${
                        precisionSteps === n
                          ? 'bg-rose-100 text-rose-900 ring-2 ring-inset ring-rose-400'
                          : 'app-card text-[rgba(23,37,84,0.62)]'
                      }`}
                    >
                      {n} 步
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onCloseItemBag}
                  className="game-btn game-btn-cream min-h-[46px] px-4 rounded-[14px] font-extrabold text-sm cursor-pointer"
                >
                  返回
                </button>
                <button
                  type="button"
                  disabled={!selectedCheck.allowed}
                  onClick={() => onUseItem(selectedDef.id, selectedDef.id === 'position-swap' ? (swapTargetId ?? undefined) : undefined, selectedDef.id === 'precision-dice' ? precisionSteps : undefined)}
                  className={`game-btn flex-1 min-h-[46px] px-4 rounded-[14px] font-display font-extrabold text-sm flex items-center justify-center gap-2 ${
                    selectedCheck.allowed
                      ? 'game-btn-sky cursor-pointer'
                      : 'bg-[rgba(23,37,84,0.08)] text-[rgba(23,37,84,0.42)] cursor-not-allowed'
                  }`}
                >
                  <ItemArtIcon itemId={selectedDef.id} className="w-5 h-5" />
                  <span>使用 {selectedDef.name}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 2. Branch Choice Modal (clean route selector keeping 3D preview path visible)
  if (match.phase === 'choosing-branch' && isHuman) {
    const previews = match.branchPreviews;
    const activePreviewId = focusedBranchId ?? previews[0]?.optionTileId ?? null;

    return (
      <div className="fixed inset-0 z-30 flex items-end sm:items-center landscape:items-center justify-center sm:justify-end landscape:justify-end px-safe pt-safe pb-safe pointer-events-none">
        <div className="pointer-events-auto game-panel animate-pop-in app-sheet w-full max-w-[340px] landscape:max-w-[380px] p-4 landscape:p-3 max-h-[86dvh] landscape:max-h-[calc(100dvh-5rem)] flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h3 className="app-title text-base sm:text-lg landscape:text-[15px] flex items-center gap-2">
              <CompassSignpostIcon3D className="w-6 h-6 landscape:w-5 landscape:h-5" />
              <span>路線選擇</span>
            </h3>
            <span className="px-2.5 py-1 rounded-full bg-[#FFD43B] text-[#422006] text-[13px] font-extrabold tabular-nums">
              剩 {match.remainingSteps} 步
            </span>
          </div>

          <div className="mt-3 landscape:mt-2 space-y-2 landscape:space-y-1.5 overflow-y-auto landscape:overflow-hidden pr-0.5 landscape:pr-0 min-h-0">
            {previews.map((preview) => {
              const isFocused = preview.optionTileId === activePreviewId;
              const primaryEnding = preview.possibleEndings[0];
              const primaryMeta = primaryEnding ? TILE_TYPE_META[primaryEnding.type] : null;

              return (
                <div
                  key={preview.optionTileId}
                  onMouseEnter={() => {
                    setFocusedBranchId(preview.optionTileId);
                    onPreviewBranch?.(preview);
                  }}
                  onFocus={() => {
                    setFocusedBranchId(preview.optionTileId);
                    onPreviewBranch?.(preview);
                  }}
                  className={`app-selectable rounded-[20px] p-3 landscape:p-2.5 ${
                    isFocused
                      ? 'bg-sky-50/95 ring-2 ring-inset ring-[#1689FF] shadow-md'
                      : 'app-card hover:ring-1 hover:ring-inset hover:ring-sky-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="app-title text-sm truncate">{preview.label}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] font-extrabold">
                        {preview.passesStarShop && (
                          <span className="text-amber-700 flex items-center gap-1">
                            <StarIcon3D className="w-3.5 h-3.5" />
                            <span>星店</span>
                          </span>
                        )}
                        {preview.passesStart && (
                          <span className="text-rose-600 flex items-center gap-1">
                            <CoinIcon3D className="w-3.5 h-3.5" />
                            <span>+5</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setFocusedBranchId(null);
                        onChooseBranch(preview.optionTileId);
                      }}
                      className="game-btn game-btn-sky app-pill-btn min-h-[44px] px-5 text-[13px] shrink-0 cursor-pointer"
                    >
                      出發
                    </button>
                  </div>

                  {!preview.isAmbiguous && primaryEnding && primaryMeta && (
                    <div className="mt-2 landscape:mt-1.5 pt-2 landscape:pt-1.5 border-t border-[rgba(23,37,84,0.09)] flex items-center gap-2">
                      <TileTypeIcon type={primaryEnding.type} className="w-5 h-5 shrink-0" />
                      <div className="text-[13px] font-extrabold text-[#172554] truncate">
                        {primaryEnding.name}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // 3. Star Shop Prompt
  if (match.phase === 'star-shop-prompt' && isHuman) {
    const effectivePrice = MatchEngine.getEffectiveStarPrice(match, currentPlayer);
    const hasDiscount = currentPlayer.activeEffects.starDiscount;
    const canAfford = currentPlayer.coins >= effectivePrice;

    return (
      <div className="fixed inset-0 z-30 bg-slate-950/22 flex items-end justify-center px-safe pt-safe pb-safe pointer-events-auto">
        <div className="game-panel animate-pop-in app-sheet w-full max-w-[340px] p-4 landscape:p-3.5 text-center max-h-full overflow-y-auto landscape:overflow-hidden">
          <div className="w-14 h-14 landscape:w-12 landscape:h-12 mx-auto rounded-[20px] bg-gradient-to-b from-amber-100 to-yellow-200 flex items-center justify-center shadow-sm">
            <StarIcon3D className="w-10 h-10 landscape:w-9 landscape:h-9" />
          </div>
          <h3 className="app-title text-xl landscape:text-lg mt-2">星星商店
          </h3>
          {hasDiscount && (
            <div className="mt-1.5 inline-flex app-chip bg-violet-100 text-violet-700">
              <ItemArtIcon itemId="star-discount-ticket" className="w-4 h-4" />
              <span>50% OFF</span>
            </div>
          )}
          <div className="mt-2.5 flex items-center justify-center gap-3 text-sm font-extrabold tabular-nums">
            <span className="flex items-center gap-1 text-[#172554]">
              <CoinIcon3D className="w-4 h-4" />
              {currentPlayer.coins}
            </span>
            <span className="text-[rgba(23,37,84,0.25)]">/</span>
            <span className="flex items-center gap-1 text-[#B45309]">
              {hasDiscount && (
                <span className="line-through text-[rgba(23,37,84,0.42)] text-[13px]">{match.board.starPrice}</span>
              )}
              <span>{effectivePrice}</span>
            </span>
          </div>

          <div className="mt-3.5 landscape:mt-2.5 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onDecideStarShop(false)}
              className="game-btn game-btn-cream flex-1 min-h-[48px] px-3 rounded-[14px] font-extrabold text-sm cursor-pointer"
            >
              {canAfford ? '不買' : '繼續'}
            </button>
            <button
              type="button"
              disabled={!canAfford}
              onClick={() => onDecideStarShop(true)}
              className={`game-btn flex-1 min-h-[48px] px-3 rounded-[14px] font-extrabold text-sm flex items-center justify-center gap-1.5 ${
                canAfford
                  ? 'game-btn-gold cursor-pointer'
                  : 'bg-[rgba(23,37,84,0.08)] text-[rgba(23,37,84,0.42)] cursor-not-allowed'
              }`}
            >
              <StarIcon3D className="w-5 h-5" />
              <span>-{effectivePrice}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4. Candy Item Shop Modal (keeps item descriptions per user rule)
  if (match.phase === 'item-shop' && isHuman) {
    const stockItems: GameItemDefinition[] = (
      match.shopStock.length > 0
        ? match.shopStock.map((id) => ItemSystem.getById(id)).filter((x): x is GameItemDefinition => Boolean(x))
        : ItemSystem.getShopInventory()
    );
    const bagFull = currentPlayer.inventory.length >= 3;
    const inspectedItem =
      stockItems.find((i) => i.id === selectedShopItemId) ?? stockItems[0] ?? null;
    const inspectedPrice = inspectedItem
      ? MatchEngine.getEffectiveItemPrice(match, inspectedItem)
      : Infinity;
    const canBuyInspected =
      Boolean(inspectedItem) &&
      !bagFull &&
      currentPlayer.coins >= inspectedPrice;

    return (
      <div className="fixed inset-0 z-30 bg-slate-950/25 flex items-end justify-center px-safe pt-safe pb-safe pointer-events-auto">
        <div className="game-panel animate-pop-in app-sheet w-full max-w-[400px] landscape:max-w-[640px] p-4 landscape:p-3.5 max-h-full flex flex-col">
          <div className="flex items-center justify-between gap-2 shrink-0">
            <h3 className="app-title text-base sm:text-lg flex items-center gap-2">
              <ShopAwningIcon3D className="w-6 h-6" />
              <span>糖果商店</span>
              {match.discountShopActive && (
                <span className="app-chip bg-emerald-100 text-emerald-700">6折</span>
              )}
              <span className="text-[13px] font-extrabold text-[rgba(23,37,84,0.42)] tabular-nums">
                {currentPlayer.inventory.length}/3
              </span>
            </h3>
            <span className="app-glass-chip px-3 py-1.5 rounded-full text-amber-950 text-[13px] font-extrabold flex items-center gap-1 tabular-nums shrink-0">
              <CoinIcon3D className="w-4 h-4" />
              <span>{currentPlayer.coins}</span>
            </span>
          </div>

          <div className="mt-3 landscape:mt-2 flex-1 min-h-0 grid grid-cols-1 landscape:grid-cols-2 gap-2 overflow-y-auto landscape:overflow-hidden pr-0.5 landscape:pr-0 content-start">
            {stockItems.map((item) => {
              const effPrice = MatchEngine.getEffectiveItemPrice(match, item);
              const affordable = currentPlayer.coins >= effPrice && !bagFull;
              const isSelected = inspectedItem?.id === item.id;
              const catMeta = ITEM_CATEGORY_META[item.category];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedShopItemId(item.id)}
                  className={`app-selectable w-full text-left p-3 landscape:p-2.5 rounded-[20px] flex items-center justify-between gap-3 cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50/95 ring-2 ring-inset ring-[#0AC470] shadow-md'
                      : 'app-card hover:ring-1 hover:ring-inset hover:ring-emerald-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-11 h-11 landscape:w-10 landscape:h-10 rounded-[14px] bg-white flex items-center justify-center shrink-0 shadow-xs">
                      <ItemArtIcon itemId={item.id} className="w-8 h-8" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="app-title text-sm">{item.name}
                        </span>
                        <span className="app-chip bg-white/80" style={{ color: catMeta.color }}>
                          {item.categoryLabel}
                        </span>
                      </div>
                      <div className="app-subtitle mt-0.5 line-clamp-2">
                        {item.effectSummary}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`min-h-[36px] px-2.5 rounded-full text-[13px] font-extrabold shrink-0 flex items-center gap-1 tabular-nums ${
                      affordable
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-slate-100 text-[rgba(23,37,84,0.42)]'
                    }`}
                  >
                    <CoinIcon3D className="w-4 h-4" />
                    {match.discountShopActive && (
                      <span className="line-through text-[11px] opacity-60">{item.price}</span>
                    )}
                    <span>{effPrice}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {inspectedItem && (
            <div className="app-footer-bar -mx-4 landscape:-mx-3.5 -mb-4 landscape:-mb-3.5 mt-3 px-4 landscape:px-3.5 pt-2.5 pb-4 landscape:pb-3.5 rounded-b-[28px] space-y-2 shrink-0">
              <div className="px-3 py-1.5 rounded-[14px] bg-white/70 app-subtitle">
                {bagFull
                  ? '背包已滿'
                  : currentPlayer.coins < inspectedPrice
                    ? `差 ${inspectedPrice - currentPlayer.coins} 金幣`
                    : inspectedItem.usageConditionText}
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedShopItemId(null);
                    onSkipShop();
                  }}
                  className="game-btn game-btn-cream min-h-[46px] px-4 rounded-[14px] font-extrabold text-sm cursor-pointer"
                >
                  離開
                </button>
                <button
                  type="button"
                  disabled={!canBuyInspected}
                  onClick={() => {
                    setSelectedShopItemId(null);
                    onBuyShopItem(inspectedItem.id);
                  }}
                  className={`game-btn flex-1 min-h-[46px] px-4 rounded-[14px] font-display font-extrabold text-sm flex items-center justify-center gap-1.5 ${
                    canBuyInspected
                      ? 'game-btn-mint cursor-pointer'
                      : 'bg-[rgba(23,37,84,0.08)] text-[rgba(23,37,84,0.42)] cursor-not-allowed'
                  }`}
                >
                  <CoinIcon3D className="w-4 h-4" />
                  <span>購買 -{inspectedPrice}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 4.5 Thief Shop Modal (factory black market: free coin steal / 40-coin star steal)
  if (match.phase === 'thief-shop' && isHuman) {
    const opponents = match.players.filter((pl) => pl.config.id !== currentPlayer.config.id);
    const target =
      opponents.find((pl) => pl.config.id === thiefTargetId) ??
      [...opponents].sort((a, b) => b.stars - a.stars || b.coins - a.coins)[0] ??
      null;
    const canStealStar =
      Boolean(target) && target!.stars >= 1 && currentPlayer.coins >= 40;
    return (
      <div className="fixed inset-0 z-30 bg-slate-950/28 flex items-end justify-center px-safe pt-safe pb-safe pointer-events-auto">
        <div className="game-panel animate-pop-in app-sheet w-full max-w-[400px] p-4 landscape:p-3.5 max-h-full flex flex-col">
          <div className="flex items-center justify-between gap-2 shrink-0">
            <h3 className="app-title text-base sm:text-lg flex items-center gap-2">
              <TileTypeIcon type="thief-shop" className="w-7 h-7" />
              <span>黑市偷竊商店</span>
            </h3>
            <span className="app-glass-chip px-3 py-1.5 rounded-full text-amber-950 text-[13px] font-extrabold flex items-center gap-1 tabular-nums shrink-0">
              <CoinIcon3D className="w-4 h-4" />
              <span>{currentPlayer.coins}</span>
            </span>
          </div>
          <p className="mt-1.5 app-subtitle shrink-0">
            選一位對手下手：偷金幣免費（隨機 5–15），偷星星要 40 金幣。只能選一個。
          </p>

          <div className="mt-2.5 landscape:mt-2 space-y-2 landscape:space-y-1.5 overflow-y-auto landscape:overflow-hidden pr-0.5 landscape:pr-0 min-h-0">
            {opponents.map((pl) => {
              const isTarget = target?.config.id === pl.config.id;
              return (
                <button
                  key={pl.config.id}
                  type="button"
                  onClick={() => setThiefTargetId(pl.config.id)}
                  className={`app-selectable w-full text-left p-3 landscape:p-2.5 rounded-[20px] flex items-center justify-between gap-3 cursor-pointer ${
                    isTarget
                      ? 'bg-slate-800 text-white ring-2 ring-inset ring-pink-400 shadow-md'
                      : 'app-card hover:ring-1 hover:ring-inset hover:ring-pink-300'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <PlayerBadgeAvatar
                      colorHex={pl.config.colorHex}
                      hatId={pl.config.cosmeticIds.hatId}
                      slotNumber={pl.config.slotIndex + 1}
                      className="w-7 h-7 shrink-0"
                    />
                    <span className="app-title text-sm truncate" style={{ color: 'inherit' }}>
                      {pl.config.name}
                    </span>
                  </span>
                  <span className="flex items-center gap-2 text-[13px] font-extrabold tabular-nums shrink-0">
                    <span className="flex items-center gap-1">
                      <StarIcon3D className="w-4 h-4" />
                      {pl.stars}
                    </span>
                    <span className="flex items-center gap-1">
                      <CoinIcon3D className="w-4 h-4" />
                      {pl.coins}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 landscape:mt-2.5 flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onResolveThiefShop('leave')}
              className="game-btn game-btn-cream min-h-[48px] px-4 rounded-[14px] font-extrabold text-sm cursor-pointer"
            >
              離開
            </button>
            <button
              type="button"
              disabled={!target}
              onClick={() => target && onResolveThiefShop('coins', target.config.id)}
              className="game-btn game-btn-sky flex-1 min-h-[48px] px-3 rounded-[14px] font-display font-extrabold text-sm cursor-pointer disabled:opacity-50"
            >
              偷金幣 · 免費
            </button>
            <button
              type="button"
              disabled={!canStealStar}
              onClick={() => target && onResolveThiefShop('star', target.config.id)}
              className={`game-btn flex-1 min-h-[48px] px-3 rounded-[14px] font-display font-extrabold text-sm flex items-center justify-center gap-1.5 ${
                canStealStar
                  ? 'game-btn-gold cursor-pointer'
                  : 'bg-[rgba(23,37,84,0.08)] text-[rgba(23,37,84,0.42)] cursor-not-allowed'
              }`}
            >
              <StarIcon3D className="w-4 h-4" />
              <span>偷星星 -40</span>
            </button>
          </div>
          {target && !canStealStar && (
            <p className="mt-2 app-subtitle text-center shrink-0">
              {target.stars < 1
                ? `${target.config.name} 沒有星星可以偷`
                : `偷星星需要 40 金幣，你還差 ${40 - currentPlayer.coins}`}
            </p>
          )}
        </div>
      </div>
    );
  }

  // 5. Interactive Event Choice Modal (only when the player must decide:
  // coin swap / gift-or-tease / factory valve. Every other event, lucky,
  // chain and party-challenge result is a scene animation + banner.)
  if (match.phase === 'event-modal' && match.activeEvent && match.pendingInteractiveEvent && isHuman) {
    const ev = match.activeEvent;
    const prompt = match.pendingInteractiveEvent;

    return (
      <div className="fixed inset-0 z-30 bg-slate-950/22 flex items-end justify-center px-safe pt-safe pb-safe pointer-events-auto">
        <div className="game-panel animate-pop-in app-sheet w-full max-w-[400px] p-4 landscape:p-3.5 text-center max-h-full overflow-y-auto landscape:overflow-hidden">
          <div className="w-14 h-14 landscape:w-12 landscape:h-12 mx-auto rounded-[20px] bg-fuchsia-50 flex items-center justify-center shadow-sm">
            <EventArtIcon eventId={ev.id} className="w-11 h-11 landscape:w-10 landscape:h-10" />
          </div>
          {ev.chainBadge && (
            <div className="mt-2 inline-flex app-chip bg-amber-100 text-amber-800">
              {ev.chainBadge}
            </div>
          )}
          <h3 className="app-title text-xl landscape:text-lg mt-1.5">
            {ev.title}
          </h3>
          {prompt.subtitle && (
            <div className="mt-1 text-[12px] font-extrabold tracking-[0.04em] text-fuchsia-700">
              {prompt.subtitle}
            </div>
          )}
          {prompt.description && (
            <p className="mt-1.5 app-subtitle">
              {prompt.description}
            </p>
          )}

          <div className="mt-3.5 landscape:mt-2.5 space-y-2 landscape:space-y-1.5">
            {prompt.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChooseInteractiveEvent(opt.id)}
                className={`game-btn w-full min-h-[48px] px-4 rounded-[14px] font-display font-extrabold text-sm flex items-center justify-between gap-2 cursor-pointer ${
                  opt.tone === 'star'
                    ? 'game-btn-gold'
                    : opt.tone === 'negative'
                      ? 'game-btn-coral'
                      : 'game-btn-sky'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                <span className="app-chip bg-white/25 shrink-0">
                  {opt.badgeText}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 6. Battle duel: no modal (duel ceremony + banners in App/overlay).

  // 7.5 Round Results Modal
  if (match.phase === 'round-results') {
    const snapshot =
      match.latestRankingSnapshot ??
      RankingService.createRoundSnapshot(match.currentRound, match.players, null);
    const isFinalRound = match.currentRound >= match.totalRounds;

    return (
      <div className="fixed inset-0 z-30 bg-slate-950/25 flex items-end justify-center px-safe pt-safe pb-safe pointer-events-auto">
        <div className="game-panel animate-pop-in app-sheet w-full max-w-[400px] p-4 landscape:p-3.5 max-h-full flex flex-col">
          <div className="text-center shrink-0">
            <div className="inline-flex items-center gap-1.5 app-section-label tabular-nums">
              <SparkleMagicIcon3D className="w-4 h-4" />
              <span>
                第 {match.currentRound} / {match.totalRounds} 輪
              </span>
            </div>
            <h3 className="app-title text-xl landscape:text-lg mt-1">目前排名
            </h3>
          </div>

          <div className="mt-3 landscape:mt-2 app-group overflow-y-auto landscape:overflow-hidden min-h-0 flex-1 shrink" style={{ overflowY: 'auto' }}>
            {snapshot.entries.map((entry) => {
              const player = match.players.find((p) => p.config.id === entry.playerId);
              if (!player) return null;
              return (
                <div
                  key={entry.playerId}
                  className={`app-row justify-between ${
                    entry.rank === 1 ? 'bg-gradient-to-r from-amber-50 to-yellow-50' : ''
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <RankMedalIcon rank={entry.rank} className="w-7 h-7 shrink-0" />
                    <PlayerBadgeAvatar
                      colorHex={player.config.colorHex}
                      hatId={player.config.cosmeticIds.hatId}
                      slotNumber={player.config.slotIndex + 1}
                      className="w-7 h-7 shrink-0"
                    />
                    <div className="min-w-0 flex items-center gap-1.5">
                      <span className="app-title text-sm truncate">{player.config.name}
                      </span>
                      {entry.isTied && (
                        <span className="app-chip bg-sky-100 text-[#1471e6] shrink-0">
                          T{entry.rank}
                        </span>
                      )}
                      {entry.rankChange !== 0 && (
                        <span
                          className={`text-[13px] font-extrabold tabular-nums shrink-0 ${
                            entry.rankChange > 0 ? 'text-emerald-600' : 'text-rose-500'
                          }`}
                        >
                          {entry.rankChange > 0
                            ? `↑${entry.rankChange}`
                            : `↓${Math.abs(entry.rankChange)}`}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-[13px] font-extrabold tabular-nums shrink-0">
                    <span className="flex items-center gap-0.5 text-amber-700 bg-amber-100/90 px-2.5 py-1 rounded-full">
                      <StarIcon3D className="w-3.5 h-3.5" />
                      {entry.stars}
                    </span>
                    <span className="flex items-center gap-0.5 text-[#172554] bg-sky-50 px-2.5 py-1 rounded-full">
                      <CoinIcon3D className="w-3.5 h-3.5" />
                      {entry.coins}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onAdvanceRoundResults}
            className="game-btn game-btn-coral app-pill-btn mt-3 landscape:mt-2.5 w-full min-h-[50px] landscape:min-h-[46px] font-display text-base cursor-pointer shrink-0"
          >
            <PlayBadgeIcon3D className="w-5 h-5" />
            <span>
              {isFinalRound ? '頒獎典禮' : `第 ${match.currentRound + 1} 輪`}
            </span>
          </button>
        </div>
      </div>
    );
  }

  // 7.8 Ground-Up Dynamic Elevation Award Ceremony (FINAL_PREPARATION - unobstructed center stage)
  if (match.phase === 'final-preparation') {
    const cPhase = match.ceremonyPhase;
    const currentAward =
      cPhase === 'award-reveal' && match.revealedAwardIndex >= 0
        ? match.ceremonyAwards[match.revealedAwardIndex] ?? null
        : null;
    const hasMoreAwards =
      cPhase === 'award-reveal' && match.revealedAwardIndex + 1 < match.ceremonyAwards.length;
    const rankings = MatchEngine.getRankings(match);
    const champions = rankings.filter((r) => r.rank === 1);

    let titleText = '頒獎典禮';
    let badgeText = `${match.board.name}`;
    let ctaLabel = '星數升起';
    if (cPhase === 'stars') {
      titleText = '星星計分';
      badgeText = `${match.totalRounds} 輪`;
      ctaLabel = match.ceremonyAwards.length > 0 ? '特別獎項' : '最終加冕';
    } else if (cPhase === 'award-reveal' && currentAward) {
      titleText = currentAward.title;
      badgeText = `${match.revealedAwardIndex + 1}/${match.ceremonyAwards.length}`;
      ctaLabel = hasMoreAwards ? '下一個獎項' : '最終加冕';
    } else if (cPhase === 'crowned') {
      titleText = champions.map((c) => c.player.config.name).join('、') || '冠軍誕生';
      badgeText = '派對冠軍';
      ctaLabel = '查看最終排名';
    }

    return (
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-end justify-center px-safe pb-safe pointer-events-none">
        <div className="pointer-events-auto game-panel animate-pop-in app-sheet w-full max-w-[400px] landscape:max-w-[440px] p-4 landscape:p-3 space-y-3 landscape:space-y-2 max-h-[86dvh] landscape:max-h-[calc(100dvh-4rem)] overflow-y-auto landscape:overflow-hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-[14px] bg-amber-100 flex items-center justify-center shadow-xs shrink-0">
                {cPhase === 'award-reveal' ? (
                  <StarIcon3D className="w-7 h-7" />
                ) : (
                  <TrophyIcon3D className="w-7 h-7" />
                )}
              </div>
              <div className="min-w-0">
                <div className="app-section-label">{badgeText}</div>
                <div className="app-title text-base sm:text-lg truncate">
                  {titleText}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={cPhase === 'crowned' ? onFinalizeMatch : onAdvanceCeremonyStep}
              className={`game-btn app-pill-btn min-h-[48px] landscape:min-h-[46px] px-5 font-display text-sm cursor-pointer shrink-0 ${
                cPhase === 'crowned' ? 'game-btn-coral' : 'game-btn-gold'
              }`}
            >
              {cPhase === 'crowned' ? (
                <TrophyIcon3D className="w-5 h-5" />
              ) : (
                <StarIcon3D className="w-5 h-5" />
              )}
              <span>{ctaLabel}</span>
            </button>
          </div>

          {currentAward && (
            <div className="pt-2 border-t border-[rgba(23,37,84,0.09)] space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`app-chip ${
                    currentAward.kind === 'unlucky'
                      ? 'bg-violet-100 text-violet-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {currentAward.kind === 'unlucky' ? '倒楣獎 · 反逆' : '正面獎'}
                </span>
                <span className="app-subtitle">
                  {currentAward.criteria ?? currentAward.badgeLabel}：{currentAward.metricValue} {currentAward.metricUnit ?? ''}
                </span>
              </div>
              {/* Live standings after this award — the reversal, visible */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {rankings.map(({ rank, player }) => (
                  <span
                    key={player.config.id}
                    className={`px-2.5 py-1 rounded-full text-[12px] font-extrabold flex items-center gap-1 tabular-nums ${
                      currentAward.winnerIds.includes(player.config.id)
                        ? 'bg-amber-100 text-amber-900 ring-1 ring-inset ring-amber-300'
                        : 'bg-white/80 border border-[rgba(23,37,84,0.09)] text-[rgba(23,37,84,0.62)]'
                    }`}
                  >
                    <span>#{rank}</span>
                    <PlayerBadgeAvatar
                      colorHex={player.config.colorHex}
                      hatId={player.config.cosmeticIds.hatId}
                      slotNumber={player.config.slotIndex + 1}
                      className="w-4 h-4"
                    />
                    <span className="max-w-[64px] truncate">{player.config.name}</span>
                    <StarIcon3D className="w-3 h-3" />
                    <span>{player.stars}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {currentAward && (
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[rgba(23,37,84,0.09)]">
              <div className="flex items-center gap-2 flex-wrap">
                {currentAward.winnerIds.map((wid) => {
                  const wp = match.players.find((pl) => pl.config.id === wid);
                  if (!wp) return null;
                  return (
                    <div
                      key={wid}
                      className="app-card px-2.5 py-1 flex items-center gap-1.5"
                    >
                      <PlayerBadgeAvatar
                        colorHex={wp.config.colorHex}
                        hatId={wp.config.cosmeticIds.hatId}
                        slotNumber={wp.config.slotIndex + 1}
                        className="w-5 h-5"
                      />
                      <span className="text-[13px] font-extrabold text-[#172554]">
                        {wp.config.name}
                      </span>
                    </div>
                  );
                })}
              </div>
              <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[13px] font-extrabold flex items-center gap-1 shrink-0 tabular-nums">
                <StarIcon3D className="w-3.5 h-3.5" />
                <span>+1</span>
              </span>
            </div>
          )}

          {cPhase === 'crowned' && champions.length > 0 && (
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[rgba(23,37,84,0.09)]">
              <div className="flex items-center gap-2 flex-wrap">
                {champions.map((ch) => (
                  <div
                    key={ch.player.config.id}
                    className="bg-amber-50 px-2.5 py-1 rounded-full flex items-center gap-1.5 ring-1 ring-inset ring-amber-300"
                  >
                    <RankMedalIcon rank={1} className="w-5 h-5" />
                    <PlayerBadgeAvatar
                      colorHex={ch.player.config.colorHex}
                      hatId={ch.player.config.cosmeticIds.hatId}
                      slotNumber={ch.player.config.slotIndex + 1}
                      className="w-5 h-5"
                    />
                    <span className="text-[13px] font-extrabold text-[#172554]">
                      {ch.player.config.name}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-1.5 text-[13px] font-extrabold tabular-nums">
                <span className="flex items-center gap-0.5 text-amber-700 bg-amber-100 px-2.5 py-1 rounded-full">
                  <StarIcon3D className="w-3.5 h-3.5" />
                  {champions[0].player.stars}
                </span>
                <span className="flex items-center gap-0.5 text-[#172554] bg-sky-50 px-2.5 py-1 rounded-full">
                  <CoinIcon3D className="w-3.5 h-3.5" />
                  {champions[0].player.coins}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 8. Match Finished Final Ranking Podium Card (zero camera buttons, zero prose)
  if (match.phase === 'match-finished') {
    const rankings = MatchEngine.getRankings(match);
    return (
      <div className="fixed inset-x-0 bottom-0 z-30 flex flex-col items-end justify-end px-safe pb-safe pointer-events-none">
        <div className="pointer-events-auto game-panel animate-pop-in app-sheet w-full max-w-full md:w-[400px] p-4 landscape:p-3 max-h-[64dvh] md:max-h-[76dvh] landscape:max-h-[calc(100dvh-3rem)] flex flex-col">
          <div className="flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-[14px] bg-amber-100 flex items-center justify-center shrink-0">
                <TrophyIcon3D className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h3 className="app-title text-base sm:text-lg truncate">最終排名
                </h3>
                <div className="app-subtitle">
                  {match.board.name}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 landscape:mt-2 space-y-2 landscape:space-y-1.5 overflow-y-auto landscape:overflow-hidden min-h-0 flex-1 pr-0.5 landscape:pr-0">
            {rankings.map(({ rank, isTied, player }, idx) => {
              // Reveal last place first, champion last; rows keep their
              // layout space while hidden so the buttons never move.
              const revealDelayMs = (rankings.length - 1 - idx) * 450;
              return (
                <div
                  key={player.config.id}
                  style={{ animationDelay: `${revealDelayMs}ms` }}
                  className={`p-2.5 landscape:p-2 rounded-[20px] flex items-center justify-between gap-2 ${
                    rank === 1
                      ? 'animate-champion-glow bg-gradient-to-r from-amber-50 to-yellow-50 ring-2 ring-inset ring-amber-300 shadow-sm'
                      : 'animate-rank-reveal app-card'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <RankMedalIcon rank={rank} className="w-7 h-7 shrink-0" />
                    <PlayerBadgeAvatar
                      colorHex={player.config.colorHex}
                      hatId={player.config.cosmeticIds.hatId}
                      slotNumber={player.config.slotIndex + 1}
                      className="w-7 h-7 shrink-0"
                    />
                    <div className="min-w-0 flex items-center gap-1.5">
                      <span className="app-title text-sm truncate">{player.config.name}
                      </span>
                      {isTied && (
                        <span className="app-chip bg-sky-100 text-[#1471e6] shrink-0">
                          T{rank}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-[13px] font-extrabold tabular-nums shrink-0">
                    <span className="flex items-center gap-0.5 text-amber-700 bg-amber-100/90 px-2 py-1 rounded-full">
                      <StarIcon3D className="w-3.5 h-3.5" />
                      <span>{player.stars}</span>
                    </span>
                    <span className="flex items-center gap-0.5 text-[#172554] bg-sky-50 px-2.5 py-1 rounded-full">
                      <CoinIcon3D className="w-3.5 h-3.5" />
                      <span>{player.coins}</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="app-footer-bar -mx-4 landscape:-mx-3 -mb-4 landscape:-mb-3 mt-3 landscape:mt-2 px-4 landscape:px-3 pt-2.5 pb-4 landscape:pb-3 rounded-b-[28px] flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onExitToMenu}
              className="game-btn game-btn-cream flex-1 min-h-[46px] landscape:min-h-[44px] rounded-[14px] font-extrabold text-sm cursor-pointer"
            >
              主選單
            </button>
            <button
              type="button"
              onClick={onPlayAgain}
              className="game-btn game-btn-coral flex-1 min-h-[46px] landscape:min-h-[44px] rounded-[14px] font-extrabold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <PlayBadgeIcon3D className="w-4 h-4" />
              <span>再玩一局</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
