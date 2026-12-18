import type {
  MinigameDefinition,
  MinigameParticipant,
  MinigameScoreEntry,
  MinigameTeamMode,
} from './types';

/**
 * 團隊小遊戲（2v2 / 1v3）共用契約。
 *
 * - 只在 4 位參賽者時出現；抽中支援團隊模式的小遊戲後，
 *   有 TEAM_MODE_CHANCE 機率改打團隊版（其餘維持全員亂鬥）。
 * - 分隊依目前排名平衡：2v2 是第 1+4 名 vs 第 2+3 名（強弱搭配），
 *   1v3 由目前領先者當那個「1」（反逆平衡），且 1 有實質優勢補償
 *   （各場景依玩法給體型/力量/速度/冷卻等強化）。
 * - 場景仍回報「個人分數」；結算時由 toTeamScoreEntries 換成隊伍分數：
 *   隊員同分、同名次、同獎勵。1v3 的 1 分數乘 SOLO_SCORE_MULTIPLIER，
 *   補上人數差（場景內的實質優勢之外再加權，避免 1 人分數追不上 3 人總和）。
 */

export const TEAM_MODE_CHANCE = 0.5;
export const SOLO_SCORE_MULTIPLIER = 2;

/** teamIndex 0 = 紅隊 / 王者，1 = 藍隊 / 挑戰者。 */
export const TEAM_COLORS = ['#FF2E54', '#2563EB'] as const;
export const SOLO_COLOR = '#F59E0B';

export function teamColorHex(participant: MinigameParticipant): string | null {
  if (participant.teamIndex === undefined) return null;
  if (participant.isSolo) return SOLO_COLOR;
  return TEAM_COLORS[participant.teamIndex];
}

export function teamLabel(participant: MinigameParticipant, mode: MinigameTeamMode): string {
  if (mode === '1v3') return participant.isSolo ? '👑 王者' : '挑戰者';
  return participant.teamIndex === 0 ? '紅隊' : '藍隊';
}

export function isTeamSession(participants: MinigameParticipant[]): boolean {
  return participants.length === 4 && participants.every((p) => p.teamIndex !== undefined);
}

export function detectTeamMode(participants: MinigameParticipant[]): MinigameTeamMode | null {
  if (!isTeamSession(participants)) return null;
  return participants.some((p) => p.isSolo) ? '1v3' : '2v2';
}

export function isTeammate(a: MinigameParticipant, b: MinigameParticipant): boolean {
  return (
    a.playerId !== b.playerId &&
    a.teamIndex !== undefined &&
    a.teamIndex === b.teamIndex
  );
}

export function isOpponent(a: MinigameParticipant, b: MinigameParticipant): boolean {
  return (
    a.playerId !== b.playerId &&
    a.teamIndex !== undefined &&
    b.teamIndex !== undefined &&
    a.teamIndex !== b.teamIndex
  );
}

/** 抽中支援團隊模式的遊戲時決定這場打哪種；回傳 null = 全員亂鬥。 */
export function rollTeamMode(
  definition: MinigameDefinition,
  playerCount: number,
  random: () => number = Math.random,
): MinigameTeamMode | null {
  if (playerCount !== 4) return null;
  const supported = definition.teamModes ?? [];
  if (supported.length === 0) return null;
  if (random() >= TEAM_MODE_CHANCE) return null;
  if (supported.length === 1) return supported[0];
  return supported[Math.floor(random() * supported.length)];
}

/**
 * 依排名（rankedPlayerIds 由領先到落後）分隊。
 * 2v2：第 1+4 名一隊、第 2+3 名一隊。1v3：領先者當 1。
 */
export function assignTeams(
  mode: MinigameTeamMode,
  rankedPlayerIds: string[],
): Record<string, 0 | 1> {
  const teams: Record<string, 0 | 1> = {};
  if (mode === '1v3') {
    rankedPlayerIds.forEach((id, idx) => {
      teams[id] = idx === 0 ? 0 : 1;
    });
  } else {
    const teamOfRank: (0 | 1)[] = [0, 1, 1, 0];
    rankedPlayerIds.forEach((id, idx) => {
      teams[id] = teamOfRank[idx] ?? 0;
    });
  }
  return teams;
}

export function applyTeamAssignment(
  participants: MinigameParticipant[],
  mode: MinigameTeamMode | null,
  teams: Record<string, 0 | 1> | null,
): MinigameParticipant[] {
  if (!mode || !teams) return participants;
  return participants.map((p) => ({
    ...p,
    teamIndex: teams[p.playerId],
    isSolo: mode === '1v3' && teams[p.playerId] === 0,
  }));
}

/** 隊伍總分：2v2 隊員個人分加總；1v3 的 1 乘上加權。 */
export function computeTeamTotals(
  participants: MinigameParticipant[],
  individualScores: Record<string, number>,
): [number, number] {
  const totals: [number, number] = [0, 0];
  for (const p of participants) {
    if (p.teamIndex === undefined) continue;
    const raw = Math.max(0, individualScores[p.playerId] ?? 0);
    totals[p.teamIndex] += p.isSolo ? raw * SOLO_SCORE_MULTIPLIER : raw;
  }
  return totals;
}

/**
 * 把場景回報的個人分換成結算用的隊伍分：
 * 同隊同分（隊伍總分），tieBreaker 用個人分（同隊內排序顯示用，不影響勝負）。
 * 注意：勝負只看隊伍總分，RewardService 的團隊結算不使用 tieBreaker 分勝負。
 */
export function toTeamScoreEntries(
  participants: MinigameParticipant[],
  entries: MinigameScoreEntry[],
): MinigameScoreEntry[] {
  const individual: Record<string, number> = {};
  for (const e of entries) individual[e.playerId] = e.score;
  const totals = computeTeamTotals(participants, individual);
  return participants.map((p) => ({
    playerId: p.playerId,
    score: p.teamIndex !== undefined ? totals[p.teamIndex] : (individual[p.playerId] ?? 0),
    tieBreaker: individual[p.playerId] ?? 0,
  }));
}

/** HUD 顯示用：每位玩家的徽章顯示隊伍總分。 */
export function toTeamHudScores(
  participants: MinigameParticipant[],
  individualScores: Record<string, number>,
): Record<string, number> {
  const totals = computeTeamTotals(participants, individualScores);
  const result: Record<string, number> = {};
  for (const p of participants) {
    result[p.playerId] =
      p.teamIndex !== undefined ? totals[p.teamIndex] : (individualScores[p.playerId] ?? 0);
  }
  return result;
}
