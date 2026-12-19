import * as THREE from 'three';
import type { MinigameParticipant, MinigameSceneFactory } from '../core/types';
import { TEAM_COLORS } from '../core/teamMode';
import type { MinigameActor } from '../scenes/MinigameArenaBase';
import { box, mat, sphere, torus } from '../scenes/DecorKit';
import { audioManager, createAdGame, makeLabelSprite, type AdContext } from '../ads/shared';

/**
 * 雙人拼臉大作戰 — 專為 2v2 設計的合作小遊戲（取代雙人搬運）。
 *
 * 紅隊左邊一張大臉、藍隊右邊一張，臉上只有淡淡的五官虛線框。
 * 每位玩家用搖桿操控自己顏色的「手」，按鍵抓起托盤上的五官
 * （眉毛×2、眼睛×2、鼻子、嘴巴、腮紅×2），拖到臉上再按鍵貼上；
 * 貼得越準分越高（PERFECT +5 / 很準 +3 / 貼上 +1），貼歪可以
 * 再抓起來重貼。8 個五官全貼完完成一張臉，兩位隊友各 +3，
 * 立刻換下一張新臉（膚色/髮型/眼睛顏色都不同），限時內拚完成張數。
 * 兩人同時各貼一邊最快——分工合作就是這款的默契。
 *
 * 場景回報個人分（貼的人得分、完成獎勵兩人都有），
 * 基礎設施會把隊員分數加總成隊伍總分。
 */

const DURATION = 55;
const FACE_X = [-3.85, 3.85] as const;
const FACE_Y = 3.55;
const FACE_RX = 1.85;
const FACE_RY = 2.15;
const TRAY_Y = 0.88;
const HAND_SPEED = 7.2;
const GRAB_RANGE = 0.85;

type FeatureKind = 'brow' | 'eye' | 'nose' | 'mouth' | 'cheek';

interface FeatureDef {
  kind: FeatureKind;
  label: string;
  /** Target offset from face centre. */
  tx: number;
  ty: number;
  /** Ghost outline scale. */
  gw: number;
  gh: number;
}

const FEATURES: FeatureDef[] = [
  { kind: 'brow', label: '左眉毛', tx: -0.78, ty: 1.02, gw: 0.62, gh: 0.2 },
  { kind: 'brow', label: '右眉毛', tx: 0.78, ty: 1.02, gw: 0.62, gh: 0.2 },
  { kind: 'eye', label: '左眼睛', tx: -0.72, ty: 0.48, gw: 0.52, gh: 0.42 },
  { kind: 'eye', label: '右眼睛', tx: 0.72, ty: 0.48, gw: 0.52, gh: 0.42 },
  { kind: 'nose', label: '鼻子', tx: 0, ty: -0.08, gw: 0.34, gh: 0.52 },
  { kind: 'mouth', label: '嘴巴', tx: 0, ty: -0.82, gw: 0.72, gh: 0.36 },
  { kind: 'cheek', label: '左腮紅', tx: -1.18, ty: -0.38, gw: 0.5, gh: 0.34 },
  { kind: 'cheek', label: '右腮紅', tx: 1.18, ty: -0.38, gw: 0.5, gh: 0.34 },
];

interface FaceStyle {
  skin: string;
  hair: string;
  hairStyle: 0 | 1 | 2 | 3;
  iris: string;
  lip: string;
  brow: string;
}

const FACE_STYLES: FaceStyle[] = [
  { skin: '#FFE3C2', hair: '#5B3A29', hairStyle: 0, iris: '#3B2F2F', lip: '#FF5C7A', brow: '#5B3A29' },
  { skin: '#FFD9B0', hair: '#22223B', hairStyle: 1, iris: '#2563EB', lip: '#FF2E54', brow: '#22223B' },
  { skin: '#F2C49B', hair: '#B5651D', hairStyle: 2, iris: '#15803D', lip: '#E85D75', brow: '#8A4B12' },
  { skin: '#FFE9D6', hair: '#FF8FAB', hairStyle: 3, iris: '#A855F7', lip: '#FF4D8D', brow: '#C2567A' },
  { skin: '#E8B98A', hair: '#0F766E', hairStyle: 0, iris: '#92400E', lip: '#D6455B', brow: '#134E4A' },
  { skin: '#FFF1DE', hair: '#F59E0B', hairStyle: 1, iris: '#0EA5E9', lip: '#FF7A59', brow: '#B45309' },
];

interface Feature {
  def: FeatureDef;
  group: THREE.Group;
  placed: boolean;
  heldBy: string | null;
  /** Best accuracy points already paid for this feature this face. */
  paid: number;
  pop: number;
}

interface Hand {
  actor: MinigameActor;
  team: 0 | 1;
  group: THREE.Group;
  pos: THREE.Vector2;
  holding: Feature | null;
  // AI state
  aiTarget: Feature | null;
  aiPhase: 'seek' | 'carry' | 'think';
  aiTimer: number;
  aiErrX: number;
  aiErrY: number;
}

interface TeamBoard {
  team: 0 | 1;
  cx: number;
  faceGroup: THREE.Group;
  features: Feature[];
  facesDone: number;
  celebrate: number;
  label: THREE.Sprite | null;
}

export const createTeamFaceScene: MinigameSceneFactory = (options) => {
  const participants: MinigameParticipant[] = options.participants.map((p, i) => ({
    ...p,
    teamIndex: p.teamIndex ?? ((i < 2 ? 0 : 1) as 0 | 1),
    isSolo: false,
  }));

  const hands = new Map<string, Hand>();
  const boards: TeamBoard[] = [];

  function buildFeature(ctx: AdContext, def: FeatureDef, style: FaceStyle): THREE.Group {
    const { arena } = ctx;
    const g = new THREE.Group();
    if (def.kind === 'eye') {
      const white = sphere(arena, 0.27, '#FFFFFF', 0, 0, 0, 0.35);
      white.scale.set(1.15, 0.92, 0.45);
      const iris = sphere(arena, 0.145, style.iris, 0, 0, 0.1, 0.3);
      iris.scale.set(1, 1, 0.5);
      const pupil = sphere(arena, 0.075, '#14141F', 0, 0, 0.16, 0.3);
      pupil.scale.set(1, 1, 0.5);
      const spark = sphere(arena, 0.04, '#FFFFFF', 0.06, 0.07, 0.2, 0.2);
      // Lashes
      for (let i = -1; i <= 1; i++) {
        const lash = box(arena, 0.05, 0.16, 0.04, '#2B2118', i * 0.17, 0.26, 0.05, 0.5);
        lash.rotation.z = -i * 0.45;
        g.add(lash);
      }
      g.add(white, iris, pupil, spark);
    } else if (def.kind === 'brow') {
      const arc = new THREE.Mesh(
        arena.trackGeometry(new THREE.TorusGeometry(0.3, 0.075, 8, 18, Math.PI * 0.85)),
        mat(arena, style.brow, 0.55),
      );
      arc.rotation.z = Math.PI * 0.08;
      arc.scale.set(1.15, 0.72, 0.7);
      arc.castShadow = true;
      g.add(arc);
    } else if (def.kind === 'nose') {
      const bridge = sphere(arena, 0.16, style.skin, 0, 0.08, 0.02, 0.5);
      bridge.scale.set(0.72, 1.5, 0.85);
      const tip = sphere(arena, 0.15, style.skin, 0, -0.16, 0.1, 0.45);
      tip.scale.set(1.15, 0.8, 0.9);
      const n1 = sphere(arena, 0.04, '#B07B54', -0.08, -0.22, 0.18, 0.6);
      const n2 = sphere(arena, 0.04, '#B07B54', 0.08, -0.22, 0.18, 0.6);
      g.add(bridge, tip, n1, n2);
    } else if (def.kind === 'mouth') {
      const smile = new THREE.Mesh(
        arena.trackGeometry(new THREE.TorusGeometry(0.32, 0.085, 10, 22, Math.PI * 0.95)),
        mat(arena, style.lip, 0.4),
      );
      smile.rotation.z = Math.PI * 1.02;
      smile.scale.set(1.15, 0.85, 0.7);
      smile.castShadow = true;
      const tongue = sphere(arena, 0.13, '#FF8FA3', 0, -0.13, 0.02, 0.45);
      tongue.scale.set(1.25, 0.62, 0.5);
      g.add(smile, tongue);
    } else {
      const blush = sphere(arena, 0.24, '#FF9EBB', 0, 0, 0, 0.7);
      blush.scale.set(1.15, 0.72, 0.32);
      blush.material = arena.trackMaterial(new THREE.MeshStandardMaterial({
        color: '#FF9EBB', roughness: 0.7, transparent: true, opacity: 0.85,
      }));
      g.add(blush);
    }
    return g;
  }

  function buildFace(ctx: AdContext, board: TeamBoard, style: FaceStyle): void {
    const { arena } = ctx;
    // Clear previous face + features.
    for (const child of [...board.faceGroup.children]) board.faceGroup.remove(child);
    for (const f of board.features) arena.scene.remove(f.group);
    board.features = [];
    for (const hand of hands.values()) {
      if (hand.team === board.team) {
        hand.holding = null;
        hand.aiTarget = null;
        hand.aiPhase = 'seek';
      }
    }

    const g = board.faceGroup;
    // Ears
    for (const side of [-1, 1]) {
      const ear = sphere(arena, 0.34, style.skin, side * (FACE_RX + 0.08), -0.05, -0.05, 0.55);
      ear.scale.set(0.55, 0.95, 0.7);
      g.add(ear);
    }
    // Head
    const head = sphere(arena, 1, style.skin, 0, 0, 0, 0.5);
    head.scale.set(FACE_RX, FACE_RY, 0.82);
    g.add(head);
    // Hair by style
    if (style.hairStyle === 0) {
      const cap = sphere(arena, 1, style.hair, 0, FACE_RY * 0.52, -0.12, 0.65);
      cap.scale.set(FACE_RX * 1.02, FACE_RY * 0.62, 0.88);
      const fringe = sphere(arena, 1, style.hair, 0, FACE_RY * 0.86, 0.32, 0.65);
      fringe.scale.set(FACE_RX * 0.92, 0.42, 0.55);
      g.add(cap, fringe);
    } else if (style.hairStyle === 1) {
      const cap = sphere(arena, 1, style.hair, 0, FACE_RY * 0.58, -0.14, 0.65);
      cap.scale.set(FACE_RX * 1.03, FACE_RY * 0.58, 0.9);
      for (const side of [-1, 1]) {
        const bun = sphere(arena, 0.52, style.hair, side * (FACE_RX * 0.82), FACE_RY * 0.92, 0, 0.65);
        const tie = torus(arena, 0.2, 0.07, TEAM_COLORS[board.team], side * (FACE_RX * 0.66), FACE_RY * 0.74, 0.28);
        g.add(bun, tie);
      }
    } else if (style.hairStyle === 2) {
      for (let i = -2; i <= 2; i++) {
        const spike = box(arena, 0.34, 0.85 - Math.abs(i) * 0.13, 0.5, style.hair,
          i * 0.42, FACE_RY + 0.18 - Math.abs(i) * 0.1, -0.05, 0.6);
        spike.rotation.z = -i * 0.22;
        g.add(spike);
      }
      const band = box(arena, FACE_RX * 1.7, 0.3, 0.95, TEAM_COLORS[board.team], 0, FACE_RY * 0.8, 0.05, 0.5);
      band.rotation.x = -0.12;
      g.add(band);
    } else {
      const cap = sphere(arena, 1, style.hair, 0, FACE_RY * 0.55, -0.16, 0.65);
      cap.scale.set(FACE_RX * 1.04, FACE_RY * 0.66, 0.92);
      for (const side of [-1, 1]) {
        const sideHair = sphere(arena, 1, style.hair, side * FACE_RX * 0.94, 0.15, -0.1, 0.65);
        sideHair.scale.set(0.34, 1.25, 0.7);
        g.add(sideHair);
      }
      // Bow
      for (const side of [-1, 1]) {
        const loop = sphere(arena, 0.26, '#FF2E54', side * 0.3 + 0.85, FACE_RY * 0.98, 0.55, 0.45);
        loop.scale.set(1.25, 0.72, 0.5);
        loop.rotation.z = side * 0.5;
        g.add(loop);
      }
      g.add(sphere(arena, 0.14, '#FFD21F', 0.85, FACE_RY * 0.98, 0.62, 0.4));
    }
    // Ghost outlines where each feature belongs.
    for (const def of FEATURES) {
      const ghost = new THREE.Mesh(
        arena.trackGeometry(new THREE.TorusGeometry(0.5, 0.028, 6, 28)),
        arena.trackMaterial(new THREE.MeshBasicMaterial({
          color: '#8A5A3B', transparent: true, opacity: 0.4, depthWrite: false,
        })),
      );
      ghost.position.set(def.tx, def.ty, 0.86);
      ghost.scale.set(def.gw, def.gh, 1);
      g.add(ghost);
    }
    g.position.set(board.cx, FACE_Y, 0);
    g.scale.setScalar(1);
    g.rotation.z = 0;

    // Features start shuffled on the tray.
    const order = FEATURES.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(ctx.rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    FEATURES.forEach((def, i) => {
      const group = buildFeature(ctx, def, style);
      const slot = order[i];
      group.position.set(board.cx + (slot - 3.5) * 0.82, TRAY_Y, 1.45);
      arena.scene.add(group);
      board.features.push({ def, group, placed: false, heldBy: null, paid: 0, pop: 0 });
    });
  }

  function refreshLabel(ctx: AdContext, board: TeamBoard): void {
    if (board.label) ctx.arena.scene.remove(board.label);
    const placed = board.features.filter((f) => f.placed).length;
    board.label = makeLabelSprite(
      ctx.arena,
      `${board.team === 0 ? '紅隊' : '藍隊'} · 完成 ${board.facesDone} 張 · ${placed}/8`,
      TEAM_COLORS[board.team], '#FFFFFF', 2.5,
    );
    board.label.position.set(board.cx, 0.22, 2.15);
    ctx.arena.scene.add(board.label);
  }

  function placeFeature(ctx: AdContext, hand: Hand, feature: Feature): void {
    const board = boards[hand.team];
    const tx = board.cx + feature.def.tx;
    const ty = FACE_Y + feature.def.ty;
    const dist = Math.hypot(hand.pos.x - tx, hand.pos.y - ty);
    const onFace = ((hand.pos.x - board.cx) / (FACE_RX + 0.25)) ** 2
      + ((hand.pos.y - FACE_Y) / (FACE_RY + 0.25)) ** 2 <= 1;
    feature.heldBy = null;
    hand.holding = null;
    if (!onFace) {
      // Dropped outside the face: falls back to the tray.
      feature.placed = false;
      feature.group.position.set(hand.pos.x, TRAY_Y, 1.45);
      ctx.setStatus(`🫳 ${hand.actor.participant.name} 把${feature.def.label}掉回托盤了`, 1.2);
      audioManager.play('back');
      return;
    }
    feature.placed = true;
    feature.pop = 1;
    feature.group.position.set(hand.pos.x, hand.pos.y, 0.92);
    const points = dist <= 0.2 ? 5 : dist <= 0.45 ? 3 : dist <= 0.85 ? 1 : 0;
    const gain = Math.max(0, points - feature.paid);
    feature.paid = Math.max(feature.paid, points);
    if (gain > 0) ctx.addScore(hand.actor, gain);
    const tag = points === 5 ? `🎯 PERFECT！${feature.def.label} +${gain}`
      : points === 3 ? `✨ 很準！${feature.def.label} +${gain}`
      : points === 1 ? `👍 貼上了${feature.def.label} +${gain}`
      : `🤪 ${feature.def.label}貼歪了，可以抓起來重貼`;
    ctx.setStatus(tag, 1.4);
    ctx.arena.spawnBurst(
      new THREE.Vector3(hand.pos.x, hand.pos.y, 1.1),
      points >= 3 ? '#FFD21F' : TEAM_COLORS[hand.team], points >= 3 ? 18 : 8,
    );
    audioManager.play(points === 5 ? 'star' : points > 0 ? 'score' : 'tap');
    refreshLabel(ctx, board);

    if (board.features.every((f) => f.placed)) {
      board.facesDone += 1;
      board.celebrate = 1.1;
      for (const teammate of hands.values()) {
        if (teammate.team === board.team) ctx.addScore(teammate.actor, 3);
      }
      ctx.setStatus(
        `🎉 ${board.team === 0 ? '紅隊' : '藍隊'}完成第 ${board.facesDone} 張臉！兩人各 +3`, 2,
      );
      ctx.arena.spawnBurst(new THREE.Vector3(board.cx, FACE_Y + 0.6, 1.2), '#FF4D8D', 30);
      ctx.arena.spawnBurst(new THREE.Vector3(board.cx, FACE_Y + 0.6, 1.2), '#FFD21F', 24);
      audioManager.play('star');
      const nextStyle = FACE_STYLES[(board.facesDone + board.team * 3) % FACE_STYLES.length];
      // Brief celebration, then the next face (handled in update via celebrate timer).
      boardPendingStyle[board.team] = nextStyle;
    }
  }

  const boardPendingStyle: (FaceStyle | null)[] = [null, null];

  function grabOrPlace(ctx: AdContext, hand: Hand): void {
    if (hand.holding) {
      placeFeature(ctx, hand, hand.holding);
      return;
    }
    const board = boards[hand.team];
    let best: Feature | null = null;
    let bestDist = GRAB_RANGE;
    for (const f of board.features) {
      if (f.heldBy) continue;
      const d = Math.hypot(f.group.position.x - hand.pos.x, f.group.position.y - hand.pos.y);
      if (d < bestDist) {
        bestDist = d;
        best = f;
      }
    }
    if (best) {
      best.heldBy = hand.actor.participant.playerId;
      best.placed = false;
      hand.holding = best;
      audioManager.play('tap');
      refreshLabel(ctx, board);
    } else if (hand.actor.participant.controlType === 'human') {
      ctx.feedback.denied(hand.actor);
      audioManager.play('back');
    }
  }

  return createAdGame(
    { ...options, participants },
    {
      duration: DURATION,
      camera: { y: 4.6, z: 12.4, lookY: 3.1 },
      stationaryActors: true,
      hideCornerPads: true,
      skyTop: '#FFB3D9',
      skyBottom: '#FFF3E0',
      fogColor: '#FFD9EC',
      floorColor: '#FFE8F2',
      floorStripe: '#FFD3E6',
      startTag: '🎭 2v2 雙人拼臉：兩人各抓五官貼到臉上，越準分越高！',
      objective: () => {
        const r = boards[0];
        const b = boards[1];
        if (!r || !b) return '把五官貼到臉上';
        return `🔴 紅隊完成 ${r.facesDone} 張 · 🔵 藍隊完成 ${b.facesDone} 張`;
      },
      spawnFor: (p) => {
        const team = (p.teamIndex ?? 0) as 0 | 1;
        const teammates = participants.filter((q) => q.teamIndex === team);
        const idx = teammates.findIndex((q) => q.playerId === p.playerId);
        return [FACE_X[team] + (idx === 0 ? -2.55 : 2.55), 0.35];
      },
      setup: (ctx) => {
        const { arena } = ctx;
        // Backdrop boards + trays per team.
        ([0, 1] as const).forEach((team) => {
          const cx = FACE_X[team];
          const boardMesh = box(arena, 5.6, 6.4, 0.25, team === 0 ? '#FFE0EA' : '#DEE9FF', cx, 3.1, -0.75, 0.8);
          boardMesh.castShadow = false;
          arena.scene.add(boardMesh);
          const frame = box(arena, 5.85, 0.28, 0.3, TEAM_COLORS[team], cx, 6.35, -0.7, 0.5);
          arena.scene.add(frame);
          const tray = box(arena, 6.9, 0.22, 1.15, TEAM_COLORS[team], cx, 0.55, 1.45, 0.45);
          arena.scene.add(tray);
          const trayLip = box(arena, 6.9, 0.3, 0.14, '#FFFFFF', cx, 0.72, 1.98, 0.5);
          arena.scene.add(trayLip);
          const faceGroup = new THREE.Group();
          arena.scene.add(faceGroup);
          boards[team] = {
            team, cx, faceGroup, features: [], facesDone: 0, celebrate: 0, label: null,
          };
        });
        // Divider curtain in the middle.
        const divider = box(arena, 0.22, 6.4, 0.3, '#FFFFFF', 0, 3.1, -0.6, 0.7);
        divider.castShadow = false;
        arena.scene.add(divider);

        boards.forEach((board) => {
          buildFace(ctx, board, FACE_STYLES[board.team * 2]);
          refreshLabel(ctx, board);
        });

        // Hands: coloured glove + ring + P label per player.
        for (const actor of ctx.actors) {
          const p = actor.participant;
          const team = (p.teamIndex ?? 0) as 0 | 1;
          const teammates = participants.filter((q) => q.teamIndex === team);
          const idx = teammates.findIndex((q) => q.playerId === p.playerId);
          const group = new THREE.Group();
          const ring = torus(arena, 0.42, 0.07, p.colorHex, 0, 0, 0);
          const palm = sphere(arena, 0.3, '#FFFFFF', 0, -0.08, 0.12, 0.45);
          palm.scale.set(1, 1.1, 0.7);
          group.add(ring, palm);
          for (let i = -1; i <= 1; i++) {
            const finger = sphere(arena, 0.11, '#FFFFFF', i * 0.19, 0.3, 0.12, 0.45);
            finger.scale.set(0.8, 1.5, 0.7);
            group.add(finger);
          }
          const cuff = box(arena, 0.52, 0.3, 0.34, p.colorHex, 0, -0.48, 0.08, 0.5);
          group.add(cuff);
          const label = makeLabelSprite(arena, `P${p.slotIndex + 1}`, p.colorHex, '#FFFFFF', 0.62);
          label.position.set(0, 0.78, 0.2);
          group.add(label);
          const startX = FACE_X[team] + (idx === 0 ? -1.7 : 1.7);
          group.position.set(startX, 1.7, 1.35);
          arena.scene.add(group);
          hands.set(p.playerId, {
            actor, team, group,
            pos: new THREE.Vector2(startX, 1.7),
            holding: null,
            aiTarget: null, aiPhase: 'seek', aiTimer: 0, aiErrX: 0, aiErrY: 0,
          });
          actor.headingYaw = 0;
        }
      },
      steerAi: (ctx, actor, dt) => {
        const hand = hands.get(actor.participant.playerId);
        if (!hand) return { mx: 0, mz: 0 };
        const board = boards[hand.team];
        if (!board || board.celebrate > 0) return { mx: 0, mz: 0 };
        const diff = actor.participant.aiDifficulty;
        const errScale = diff === 'hard' ? 0.12 : diff === 'normal' ? 0.34 : 0.62;
        const thinkTime = diff === 'hard' ? 0.12 : diff === 'normal' ? 0.3 : 0.55;

        if (hand.aiPhase === 'think') {
          hand.aiTimer -= dt;
          if (hand.aiTimer <= 0) hand.aiPhase = hand.holding ? 'carry' : 'seek';
          return { mx: 0, mz: 0 };
        }
        // Pick a feature nobody holds (prefer unplaced; re-fix badly placed own work rarely).
        if (!hand.holding && (!hand.aiTarget || hand.aiTarget.heldBy)) {
          const teammateHolding = [...hands.values()]
            .filter((h) => h.team === hand.team && h !== hand)
            .map((h) => h.holding);
          const candidates = board.features.filter(
            (f) => !f.heldBy && !teammateHolding.includes(f) && (!f.placed || f.paid === 0),
          );
          hand.aiTarget = candidates.length > 0
            ? candidates[Math.floor(ctx.rng() * candidates.length)]
            : null;
          hand.aiErrX = (ctx.rng() * 2 - 1) * errScale;
          hand.aiErrY = (ctx.rng() * 2 - 1) * errScale;
        }
        const goal = hand.holding
          ? new THREE.Vector2(
            board.cx + hand.holding.def.tx + hand.aiErrX,
            FACE_Y + hand.holding.def.ty + hand.aiErrY,
          )
          : hand.aiTarget
            ? new THREE.Vector2(hand.aiTarget.group.position.x, hand.aiTarget.group.position.y)
            : null;
        if (!goal) return { mx: 0, mz: 0 };
        const dx = goal.x - hand.pos.x;
        const dy = goal.y - hand.pos.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.16) {
          hand.aiPhase = 'think';
          hand.aiTimer = thinkTime;
          hand.aiTarget = null;
          return { mx: 0, mz: 0, act: true };
        }
        const speedScale = diff === 'hard' ? 1 : diff === 'normal' ? 0.82 : 0.62;
        const arrive = Math.min(1, dist / 0.7);
        return {
          mx: (dx / dist) * speedScale * arrive,
          mz: -(dy / dist) * speedScale * arrive,
        };
      },
      update: (ctx, dt, elapsed) => {
        for (const board of boards) {
          if (board.celebrate > 0) {
            board.celebrate -= dt;
            const s = 1 + Math.sin(Math.min(1, 1.1 - board.celebrate) * Math.PI) * 0.07;
            board.faceGroup.scale.setScalar(s);
            board.faceGroup.rotation.z = Math.sin(elapsed * 14) * 0.03;
            if (board.celebrate <= 0) {
              board.faceGroup.scale.setScalar(1);
              board.faceGroup.rotation.z = 0;
              const style = boardPendingStyle[board.team] ?? FACE_STYLES[0];
              boardPendingStyle[board.team] = null;
              buildFace(ctx, board, style);
              refreshLabel(ctx, board);
            }
          }
          for (const f of board.features) {
            if (f.pop > 0) {
              f.pop = Math.max(0, f.pop - dt * 3.2);
              const s = 1 + Math.sin(f.pop * Math.PI) * 0.28;
              f.group.scale.setScalar(s);
            }
          }
        }

        for (const hand of hands.values()) {
          const pid = hand.actor.participant.playerId;
          const stick = ctx.sticks.get(pid) ?? { mx: 0, mz: 0 };
          const board = boards[hand.team];
          if (board.celebrate <= 0) {
            // Stick up (mz negative) moves the hand up the face.
            hand.pos.x += stick.mx * HAND_SPEED * dt;
            hand.pos.y += -stick.mz * HAND_SPEED * dt;
            const minX = hand.team === 0 ? -7.55 : 0.35;
            const maxX = hand.team === 0 ? -0.35 : 7.55;
            hand.pos.x = THREE.MathUtils.clamp(hand.pos.x, minX, maxX);
            hand.pos.y = THREE.MathUtils.clamp(hand.pos.y, 0.45, 6.15);
            if (ctx.pressed.has(pid)) grabOrPlace(ctx, hand);
          }
          const bob = Math.sin(elapsed * 3 + hand.actor.participant.slotIndex * 1.7) * 0.045;
          hand.group.position.set(hand.pos.x, hand.pos.y + bob, 1.35);
          hand.group.rotation.z = THREE.MathUtils.clamp(-stick.mx * 0.35, -0.4, 0.4);
          if (hand.holding) {
            hand.holding.group.position.set(hand.pos.x, hand.pos.y - 0.15, 1.15);
            hand.holding.group.rotation.z = Math.sin(elapsed * 6) * 0.06;
          }
          ctx.setReady(hand.actor, hand.holding ? 0.35 : 1);
        }
      },
    },
  );
};
