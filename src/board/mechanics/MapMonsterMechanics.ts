import { EconomySystem, type EconomyTransaction } from '../../core/EconomySystem';
import type { PlayerState } from '../../players/PlayerState';
import type { BoardTileDefinition } from '../types';

/**
 * Per-map roaming monster mechanics.
 *
 * Each board has one monster that patrols a fixed route of ordinary tiles,
 * advancing one patrol tile per round (deterministic from the round number,
 * so the 3D rig in `src/scene/MapMonsterRig.ts` and this logic always agree
 * without extra state). The monster's current tile and its next patrol tile
 * are both "danger tiles" (shown with red rings in the scene); landing on
 * either triggers the map-specific effect instead of the tile's own effect.
 *
 * Frequency is deliberately restrained: 2 danger tiles out of ~32, landing
 * only (passing through does not trigger), modest penalties.
 */

export type MapMonsterEffectKind =
  | 'candy-bounce' // Sunny Candy Island: lose coins + bounced back 2 tiles
  | 'storm-blowback' // Dreamy Cloud Kingdom: blown back 3 tiles
  | 'claw-swap' // Mystery Candy Factory: mechanical claw swaps you with a rival
  | 'octopus-grab' // Undersea Pearl Kingdom: grabbed, skip your next turn
  | 'clown-juggle'; // Moonlight Carnival: clown scatters your coins to rivals

export interface MapMonsterDefinition {
  boardId: string;
  monsterName: string;
  effectKind: MapMonsterEffectKind;
  /** Patrol route, in board order. Ordinary tiles only (no star/shop/start). */
  patrolTileIds: string[];
  hint: string;
}

export const MAP_MONSTERS: Record<string, MapMonsterDefinition> = {
  'sunny-candy-island': {
    boardId: 'sunny-candy-island',
    monsterName: '糖果怪',
    effectKind: 'candy-bounce',
    patrolTileIds: ['t01', 't04', 't06', 't12', 't18', 't21'],
    hint: '糖果怪每輪巡邏移動：踩中牠所在的紅圈格會被搶走 6 金幣並彈飛退回 2 格',
  },
  'dreamy-cloud-kingdom': {
    boardId: 'dreamy-cloud-kingdom',
    monsterName: '雷雲精靈',
    effectKind: 'storm-blowback',
    patrolTileIds: ['c01', 'c05', 'c08', 'c15', 'c18', 'c25'],
    hint: '雷雲精靈每輪漂移巡邏：踩中紅圈格會被強風吹退 3 格',
  },
  'mystery-candy-factory': {
    boardId: 'mystery-candy-factory',
    monsterName: '機械手怪',
    effectKind: 'claw-swap',
    patrolTileIds: ['f01', 'f04', 'f10', 'f15', 'f19', 'f25'],
    hint: '機械手怪每輪沿產線巡邏：踩中紅圈格會被機械手抓起，與隨機對手交換位置',
  },
  'undersea-pearl-kingdom': {
    boardId: 'undersea-pearl-kingdom',
    monsterName: '章魚怪',
    effectKind: 'octopus-grab',
    patrolTileIds: ['u01', 'u06', 'u16', 'u18', 'u24'],
    hint: '章魚怪每輪游動巡邏：踩中紅圈格會被觸手纏住，下一回合停一回合',
  },
  'moonlight-carnival': {
    boardId: 'moonlight-carnival',
    monsterName: '月光小丑',
    effectKind: 'clown-juggle',
    // 8 patrol stops spread around the big 49-tile grounds (incl. one
    // skybridge tile), in loop order; ordinary tiles only.
    patrolTileIds: ['m01', 'm05', 'm10', 'm15', 'm22', 'm29', 'm33', 'm48'],
    hint: '月光小丑每輪巡邏嘉年華：踩中紅圈格會被撒走最多 9 金幣，分給其他玩家',
  },
};

export function getMapMonster(boardId: string): MapMonsterDefinition | null {
  return MAP_MONSTERS[boardId] ?? null;
}

/** Monster tile for a round plus the tile it moves to next round. */
export function getMonsterDangerTiles(
  boardId: string,
  round: number,
): { currentTileId: string; nextTileId: string } | null {
  const def = getMapMonster(boardId);
  if (!def || def.patrolTileIds.length === 0) return null;
  const len = def.patrolTileIds.length;
  const idx = (((round - 1) % len) + len) % len;
  return {
    currentTileId: def.patrolTileIds[idx],
    nextTileId: def.patrolTileIds[(idx + 1) % len],
  };
}

export interface MonsterEncounterResolution {
  handled: true;
  players: PlayerState[];
  ledger: EconomyTransaction[];
  extraStepsToMove: 0;
  warpedToTileId?: string;
  noticeTitle: string;
  noticeDescription: string;
  noticeTone: 'negative';
  animationHint: 'fall';
  sfxHint?: 'gear' | 'portal';
}

/** Walk backwards along the board graph (reverse of nextTileIds). */
function walkBackTiles(
  tiles: BoardTileDefinition[],
  fromTileId: string,
  steps: number,
): string {
  const byId = new Map(tiles.map((t) => [t.id, t]));
  const predecessors = new Map<string, BoardTileDefinition[]>();
  for (const tile of tiles) {
    for (const nextId of tile.nextTileIds) {
      const list = predecessors.get(nextId) ?? [];
      list.push(tile);
      predecessors.set(nextId, list);
    }
  }
  const startTile = byId.get(fromTileId);
  if (!startTile) return fromTileId;
  let current: BoardTileDefinition = startTile;
  const visited = new Set<string>([current.id]);
  const stepBack = (): boolean => {
    const preds = (predecessors.get(current.id) ?? []).filter((p) => !visited.has(p.id));
    if (preds.length === 0) return false;
    // At branch merges prefer the main loop (lower index) over branch tiles.
    preds.sort((a, b) => a.index - b.index);
    current = preds[0];
    visited.add(current.id);
    return true;
  };
  for (let i = 0; i < steps; i++) {
    if (!stepBack() || current.type === 'start') break;
  }
  // Don't leave the victim sitting on a star/shop tile (it would not trigger).
  let guard = 0;
  while ((current.type === 'star' || current.type === 'shop') && guard < 2) {
    if (!stepBack()) break;
    guard++;
  }
  return current.id;
}

function markTriggered(players: PlayerState[], playerId: string): PlayerState[] {
  return players.map((p) =>
    p.config.id === playerId
      ? {
          ...p,
          boardStats: {
            ...p.boardStats,
            mechanicTriggersCount: (p.boardStats.mechanicTriggersCount ?? 0) + 1,
          },
        }
      : p,
  );
}

/**
 * Returns a resolution when the landing tile is a monster danger tile,
 * otherwise null (normal tile/mechanic resolution continues).
 */
export function resolveMonsterEncounter(params: {
  boardId: string;
  tile: BoardTileDefinition;
  boardTiles: BoardTileDefinition[];
  players: PlayerState[];
  currentPlayerIndex: number;
  round: number;
  ledger: EconomyTransaction[];
}): MonsterEncounterResolution | null {
  const { boardId, tile, boardTiles, players, currentPlayerIndex, round, ledger } = params;
  const def = getMapMonster(boardId);
  const danger = getMonsterDangerTiles(boardId, round);
  if (!def || !danger) return null;
  if (tile.id !== danger.currentTileId && tile.id !== danger.nextTileId) return null;
  // Never pre-empt star purchases / shops / start, even if routes change later.
  if (tile.type === 'star' || tile.type === 'shop' || tile.type === 'start') return null;

  const player = players[currentPlayerIndex];
  const name = player.config.name;
  const tileName = (id: string) => boardTiles.find((t) => t.id === id)?.name ?? id;

  if (def.effectKind === 'candy-bounce') {
    const destId = walkBackTiles(boardTiles, tile.id, 2);
    const coinRes = EconomySystem.applyCoinDelta(
      players,
      player.config.id,
      -6,
      round,
      `地圖怪物：${def.monsterName}搶走金幣`,
      ledger,
    );
    let nextPlayers = markTriggered(coinRes.players, player.config.id);
    if (destId !== tile.id) {
      nextPlayers = nextPlayers.map((p, idx) =>
        idx === currentPlayerIndex ? { ...p, currentTileId: destId } : p,
      );
    }
    return {
      handled: true,
      players: nextPlayers,
      ledger: coinRes.ledger,
      extraStepsToMove: 0,
      warpedToTileId: destId !== tile.id ? destId : undefined,
      noticeTitle: `${def.monsterName}來襲！`,
      noticeDescription:
        `${name} 踩中${def.monsterName}的巡邏格，被搶走 ${Math.abs(coinRes.actualDelta)} 金幣` +
        (destId !== tile.id ? `，還被彈飛退回「${tileName(destId)}」！` : '！'),
      noticeTone: 'negative',
      animationHint: 'fall',
    };
  }

  if (def.effectKind === 'storm-blowback') {
    const destId = walkBackTiles(boardTiles, tile.id, 3);
    if (destId === tile.id) {
      const coinRes = EconomySystem.applyCoinDelta(
        players,
        player.config.id,
        -4,
        round,
        `地圖怪物：${def.monsterName}強風襲擊`,
        ledger,
      );
      return {
        handled: true,
        players: markTriggered(coinRes.players, player.config.id),
        ledger: coinRes.ledger,
        extraStepsToMove: 0,
        noticeTitle: `${def.monsterName}的強風！`,
        noticeDescription: `${name} 被強風吹得東倒西歪，掉了 ${Math.abs(coinRes.actualDelta)} 金幣！`,
        noticeTone: 'negative',
        animationHint: 'fall',
      };
    }
    const nextPlayers = markTriggered(players, player.config.id).map((p, idx) =>
      idx === currentPlayerIndex ? { ...p, currentTileId: destId } : p,
    );
    return {
      handled: true,
      players: nextPlayers,
      ledger,
      extraStepsToMove: 0,
      warpedToTileId: destId,
      noticeTitle: `${def.monsterName}的強風！`,
      noticeDescription: `${name} 被${def.monsterName}的強風吹退，落回「${tileName(destId)}」！`,
      noticeTone: 'negative',
      animationHint: 'fall',
    };
  }

  if (def.effectKind === 'claw-swap') {
    const opponents = players
      .map((p, idx) => ({ p, idx }))
      .filter(({ idx }) => idx !== currentPlayerIndex);
    const target = opponents[Math.floor(Math.random() * opponents.length)];
    if (!target || target.p.currentTileId === tile.id) {
      const coinRes = EconomySystem.applyCoinDelta(
        players,
        player.config.id,
        -5,
        round,
        `地圖怪物：${def.monsterName}抓取維修費`,
        ledger,
      );
      return {
        handled: true,
        players: markTriggered(coinRes.players, player.config.id),
        ledger: coinRes.ledger,
        extraStepsToMove: 0,
        noticeTitle: `${def.monsterName}抓人！`,
        noticeDescription: `${name} 被機械手抓起又放下，還被收了 ${Math.abs(coinRes.actualDelta)} 金幣維修費！`,
        noticeTone: 'negative',
        animationHint: 'fall',
        sfxHint: 'gear',
      };
    }
    const destId = target.p.currentTileId;
    const nextPlayers = markTriggered(players, player.config.id).map((p, idx) => {
      if (idx === currentPlayerIndex) return { ...p, currentTileId: destId };
      if (idx === target.idx) return { ...p, currentTileId: tile.id };
      return p;
    });
    return {
      handled: true,
      players: nextPlayers,
      ledger,
      extraStepsToMove: 0,
      warpedToTileId: destId,
      noticeTitle: `${def.monsterName}抓人換位！`,
      noticeDescription: `機械手抓起 ${name}，與 ${target.p.config.name} 交換位置！${name} 被放到「${tileName(destId)}」。`,
      noticeTone: 'negative',
      animationHint: 'fall',
      sfxHint: 'gear',
    };
  }

  if (def.effectKind === 'clown-juggle') {
    const opponents = players.filter((_, idx) => idx !== currentPlayerIndex);
    const takeRes = EconomySystem.applyCoinDelta(
      players,
      player.config.id,
      -9,
      round,
      `地圖怪物：${def.monsterName}撒走金幣`,
      ledger,
    );
    const taken = Math.abs(takeRes.actualDelta);
    if (taken === 0 || opponents.length === 0) {
      // Nothing to juggle: the clown bounces the victim back instead.
      const destId = walkBackTiles(boardTiles, tile.id, 2);
      const nextPlayers = markTriggered(takeRes.players, player.config.id).map((p, idx) =>
        idx === currentPlayerIndex && destId !== tile.id ? { ...p, currentTileId: destId } : p,
      );
      return {
        handled: true,
        players: nextPlayers,
        ledger: takeRes.ledger,
        extraStepsToMove: 0,
        warpedToTileId: destId !== tile.id ? destId : undefined,
        noticeTitle: `${def.monsterName}戲耍你！`,
        noticeDescription:
          `${name} 口袋空空，${def.monsterName}把你當雜耍球拋著玩` +
          (destId !== tile.id ? `，落回「${tileName(destId)}」！` : '！'),
        noticeTone: 'negative',
        animationHint: 'fall',
      };
    }
    // Scatter the taken coins evenly to every rival (clown keeps the rest).
    const perRival = Math.floor(taken / opponents.length);
    let nextPlayers = takeRes.players;
    let nextLedger = takeRes.ledger;
    if (perRival > 0) {
      for (const rival of opponents) {
        const giveRes = EconomySystem.applyCoinDelta(
          nextPlayers,
          rival.config.id,
          perRival,
          round,
          `地圖怪物：${def.monsterName}撒幣紅包`,
          nextLedger,
        );
        nextPlayers = giveRes.players;
        nextLedger = giveRes.ledger;
      }
    }
    return {
      handled: true,
      players: markTriggered(nextPlayers, player.config.id),
      ledger: nextLedger,
      extraStepsToMove: 0,
      noticeTitle: `${def.monsterName}撒幣秀！`,
      noticeDescription:
        `${name} 踩中${def.monsterName}的巡邏格，被撒走 ${taken} 金幣` +
        (perRival > 0 ? `，每位對手各撿到 ${perRival} 金幣！` : '！'),
      noticeTone: 'negative',
      animationHint: 'fall',
    };
  }

  // octopus-grab: skip next turn (consumed in MatchEngine turn advance).
  const nextPlayers = markTriggered(players, player.config.id).map((p, idx) =>
    idx === currentPlayerIndex
      ? { ...p, boardStats: { ...p.boardStats, skipNextTurn: true } }
      : p,
  );
  return {
    handled: true,
    players: nextPlayers,
    ledger,
    extraStepsToMove: 0,
    noticeTitle: `${def.monsterName}纏住你了！`,
    noticeDescription: `${name} 被${def.monsterName}的觸手纏住掙脫不了，下一回合停一回合！`,
    noticeTone: 'negative',
    animationHint: 'fall',
  };
}
