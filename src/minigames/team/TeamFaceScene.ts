import * as THREE from 'three';
import type { MinigameParticipant, MinigameSceneFactory } from '../core/types';
import { TEAM_COLORS } from '../core/teamMode';
import type { MinigameActor } from '../scenes/MinigameArenaBase';
import { box, cyl, mat, sphere, torus } from '../scenes/DecorKit';
import { audioManager, createAdGame, makeLabelSprite, type AdContext } from '../ads/shared';

/**
 * 雙人拼臉大作戰 — 照 Super Mario Party「Making Faces（臉譜吊臂）」還原：
 *
 * 2v2 工廠裡，紅藍兩隊各有一張沒有五官的大臉底圖和一台吊臂。
 * 吊臂依序吊來三件五官（眼睛 → 鼻子 → 嘴巴），每件 10 秒：
 * 一位隊友只控制左右、另一位只控制上下（站在地上大按鈕上踩），
 * 兩人合力把五官移到正確位置，時間到吊臂自動放下——不能提早放，
 * 影子是落點提示。三件都放完公布準確度 %，% 高的隊伍贏。
 *
 * 分數：每件準確度換算成隊伍分（兩位隊友同分），最後再依總準確度加分。
 */

const DURATION = 40;
const FEATURE_TIME = 10;
const FACE_X = [-3.9, 3.9] as const;
const FACE_Y = 3.45;
const FACE_RX = 1.8;
const FACE_RY = 2.05;
const CRANE_Y = 6.55;
const MOVE_SPEED = 2.6;

type FeatureKind = 'eyes' | 'nose' | 'mouth';
const FEATURE_ORDER: FeatureKind[] = ['eyes', 'nose', 'mouth'];
const FEATURE_LABEL: Record<FeatureKind, string> = {
  eyes: '眼睛', nose: '鼻子', mouth: '嘴巴',
};
/** Correct spot on the face (offset from face centre). */
const FEATURE_TARGET: Record<FeatureKind, { x: number; y: number }> = {
  eyes: { x: 0, y: 0.52 },
  nose: { x: 0, y: -0.12 },
  mouth: { x: 0, y: -0.88 },
};

interface TeamState {
  team: 0 | 1;
  cx: number;
  /** Crane-held feature centre, offset from face centre. */
  pos: THREE.Vector2;
  featureGroup: THREE.Group | null;
  shadow: THREE.Mesh | null;
  trolley: THREE.Mesh;
  cable: THREE.Mesh;
  claw: THREE.Group;
  timerBar: THREE.Mesh;
  label: THREE.Sprite | null;
  accuracy: number[];
  placed: THREE.Group[];
  /** Floor buttons under the two teammates (depress while moving). */
  buttons: THREE.Mesh[];
  aiErr: THREE.Vector2;
}

export const createTeamFaceScene: MinigameSceneFactory = (options) => {
  const participants: MinigameParticipant[] = options.participants.map((p, i) => ({
    ...p,
    teamIndex: p.teamIndex ?? ((i < 2 ? 0 : 1) as 0 | 1),
    isSolo: false,
  }));
  const teams: TeamState[] = [];
  let featureIdx = 0;
  let phase: 'aim' | 'drop' | 'reveal' = 'aim';
  let phaseTimer = FEATURE_TIME;
  let dropFrom = new THREE.Vector2();
  let announced = false;
  // Same random start offset for both teams each feature (fair).
  let startOffset = new THREE.Vector2(1.2, 0.9);

  const teammatesOf = (team: 0 | 1) =>
    participants.filter((p) => p.teamIndex === team);
  /** Role: first teammate = horizontal, second = vertical (original split). */
  const roleOf = (p: MinigameParticipant): 'h' | 'v' =>
    teammatesOf((p.teamIndex ?? 0) as 0 | 1).findIndex((q) => q.playerId === p.playerId) === 0
      ? 'h' : 'v';

  function buildFeature(ctx: AdContext, kind: FeatureKind): THREE.Group {
    const { arena } = ctx;
    const g = new THREE.Group();
    if (kind === 'eyes') {
      for (const side of [-1, 1]) {
        const white = sphere(arena, 0.34, '#FFFFFF', side * 0.68, 0, 0, 0.35);
        white.scale.set(0.85, 1.15, 0.45);
        const iris = sphere(arena, 0.16, '#2563EB', side * 0.68, 0.02, 0.13, 0.3);
        iris.scale.set(1, 1.25, 0.5);
        const pupil = sphere(arena, 0.085, '#172554', side * 0.68, 0.02, 0.2, 0.3);
        pupil.scale.set(1, 1.3, 0.5);
        const brow = box(arena, 0.62, 0.13, 0.1, '#5B3A29', side * 0.68, 0.52, 0.05, 0.6);
        brow.rotation.z = side * -0.12;
        g.add(white, iris, pupil, brow);
      }
    } else if (kind === 'nose') {
      const nose = sphere(arena, 0.34, '#F2B183', 0, 0, 0.05, 0.5);
      nose.scale.set(0.95, 1.25, 0.8);
      const tip = sphere(arena, 0.17, '#FFC9A3', 0, -0.16, 0.24, 0.45);
      g.add(nose, tip);
      for (const side of [-1, 1]) {
        g.add(sphere(arena, 0.055, '#B5651D', side * 0.13, -0.3, 0.3, 0.6));
      }
    } else {
      // Big smiling mouth with moustache-like upper lip shading.
      const mouth = torus(arena, 0.52, 0.16, '#B91C1C', 0, 0.08, 0);
      mouth.scale.set(1.25, 0.85, 0.55);
      const inner = sphere(arena, 0.44, '#7F1D1D', 0, -0.02, -0.02, 0.5);
      inner.scale.set(1.3, 0.72, 0.35);
      const teeth = box(arena, 0.72, 0.16, 0.08, '#FFFFFF', 0, 0.16, 0.1, 0.35);
      const tongue = sphere(arena, 0.26, '#FF8FAB', 0, -0.24, 0.08, 0.45);
      tongue.scale.set(1.25, 0.55, 0.4);
      g.add(inner, mouth, teeth, tongue);
    }
    return g;
  }

  function shadowSize(kind: FeatureKind): [number, number] {
    return kind === 'eyes' ? [1.9, 1.15] : kind === 'nose' ? [0.75, 0.95] : [1.55, 0.85];
  }

  function setLabel(ctx: AdContext, t: TeamState, text: string): void {
    if (t.label) ctx.arena.scene.remove(t.label);
    t.label = makeLabelSprite(ctx.arena, text, TEAM_COLORS[t.team], '#FFFFFF', 2.5);
    t.label.position.set(t.cx, 0.98, 1.2);
    ctx.arena.scene.add(t.label);
  }

  function startFeature(ctx: AdContext): void {
    phase = 'aim';
    phaseTimer = FEATURE_TIME;
    const kind = FEATURE_ORDER[featureIdx];
    const target = FEATURE_TARGET[kind];
    // Random start away from the target, identical for both teams.
    const ang = ctx.rng() * Math.PI * 2;
    const dist = 1.15 + ctx.rng() * 0.55;
    startOffset = new THREE.Vector2(
      THREE.MathUtils.clamp(target.x + Math.cos(ang) * dist, -1.45, 1.45),
      THREE.MathUtils.clamp(target.y + Math.sin(ang) * dist * 0.8, -1.55, 1.6),
    );
    for (const t of teams) {
      t.pos.copy(startOffset);
      t.aiErr.set((ctx.rng() - 0.5) * 0.5, (ctx.rng() - 0.5) * 0.5);
      if (t.featureGroup) ctx.arena.scene.remove(t.featureGroup);
      if (t.shadow) ctx.arena.scene.remove(t.shadow);
      t.featureGroup = buildFeature(ctx, kind);
      ctx.arena.scene.add(t.featureGroup);
      const [sw, sh] = shadowSize(kind);
      t.shadow = new THREE.Mesh(
        ctx.arena.trackGeometry(new THREE.CircleGeometry(0.5, 24)),
        mat(ctx.arena, '#172554', 0.9, { transparent: true, opacity: 0.28 }),
      );
      t.shadow.scale.set(sw, sh, 1);
      t.shadow.position.z = 0.32;
      ctx.arena.scene.add(t.shadow);
      setLabel(ctx, t, `第 ${featureIdx + 1} 件 · ${FEATURE_LABEL[kind]}`);
    }

  }

  function dropFeature(ctx: AdContext): void {
    phase = 'drop';
    phaseTimer = 0.65;
    dropFrom.copy(teams[0]?.pos ?? new THREE.Vector2());
    audioManager.play('tap');
  }

  function landFeature(ctx: AdContext): void {
    const kind = FEATURE_ORDER[featureIdx];
    const target = FEATURE_TARGET[kind];
    for (const t of teams) {
      const dist = t.pos.distanceTo(new THREE.Vector2(target.x, target.y));
      const pct = Math.max(0, Math.min(100, Math.round(100 - dist * 52)));
      t.accuracy.push(pct);
      // Stick it on the face.
      if (t.featureGroup) {
        t.featureGroup.position.set(t.cx + t.pos.x, FACE_Y + t.pos.y, 0.38);
        t.placed.push(t.featureGroup);
        t.featureGroup = null;
      }
      if (t.shadow) { ctx.arena.scene.remove(t.shadow); t.shadow = null; }
      setLabel(ctx, t, `${FEATURE_LABEL[kind]} ${pct}%`);
      const points = Math.round(pct / 10);
      for (const p of teammatesOf(t.team)) {
        const actor = ctx.actors.find((a) => a.participant.playerId === p.playerId);
        if (actor) ctx.addScore(actor, points);
      }
      ctx.arena.spawnBurst(
        new THREE.Vector3(t.cx + t.pos.x, FACE_Y + t.pos.y, 0.9),
        pct >= 85 ? '#FFD21F' : TEAM_COLORS[t.team], pct >= 85 ? 22 : 10,
      );
    }
    audioManager.play('score');
    featureIdx += 1;
    if (featureIdx >= FEATURE_ORDER.length) {
      phase = 'reveal';
      phaseTimer = 4.5;
      const totals = teams.map((t) =>
        Math.round(t.accuracy.reduce((a, b) => a + b, 0) / t.accuracy.length));
      teams.forEach((t, i) => setLabel(ctx, t, `準確度 ${totals[i]}%`));
      if (!announced) {
        announced = true;
        const winner = totals[0] === totals[1] ? null : totals[0] > totals[1] ? 0 : 1;
        ctx.setStatus(
          winner === null
            ? `🎭 平手！兩隊都是 ${totals[0]}%`
            : `🎭 ${winner === 0 ? '🔴 紅隊' : '🔵 藍隊'} ${totals[winner]}% 勝出！`,
          4,
        );
        // Bonus by total accuracy so the % decides the minigame.
        teams.forEach((t, i) => {
          for (const p of teammatesOf(t.team)) {
            const actor = ctx.actors.find((a) => a.participant.playerId === p.playerId);
            if (actor) ctx.addScore(actor, Math.round(totals[i] / 10));
          }
        });
      }
    } else {
      startFeature(ctx);
    }
  }

  return createAdGame(
    { ...options, participants },
    {
      duration: DURATION,
      camera: { y: 4.35, z: 12.6, lookY: 3.55 },
      stationaryActors: true,
      hideCornerPads: true,
      skyTop: '#93C5FD',
      skyBottom: '#FEF3C7',
      fogColor: '#DBEAFE',
      floorColor: '#E2E8F0',
      floorStripe: '#CBD5E1',
      startTag: '🏗️ 臉譜吊臂：一人左右、一人上下，把五官吊到正確位置！',
      objective: () => (phase === 'reveal'
        ? '🎭 準確度公布！'
        : `🏗️ ${FEATURE_LABEL[FEATURE_ORDER[Math.min(2, featureIdx)]]} · ${Math.max(0, Math.ceil(phaseTimer))} 秒後放下`),
      spawnFor: (p) => {
        const team = (p.teamIndex ?? 0) as 0 | 1;
        return [FACE_X[team] + (roleOf(p) === 'h' ? -2.35 : 2.35), 2.6];
      },
      setup: (ctx) => {
        const { arena } = ctx;
        // Factory backdrop: wall panels, pipes, warning stripes.
        const wall = box(arena, 17.5, 8.6, 0.3, '#BFDBFE', 0, 3.9, -1.15, 0.9);
        wall.castShadow = false;
        arena.scene.add(wall);
        for (let i = 0; i < 7; i++) {
          arena.scene.add(box(arena, 0.14, 8.6, 0.1, '#93C5FD', -7.5 + i * 2.5, 3.9, -0.97, 0.9));
        }
        const pipe = cyl(arena, 0.22, 0.22, 17.5, '#64748B', 0, 7.85, -0.8, 12, 0.4);
        pipe.rotation.z = Math.PI / 2;
        arena.scene.add(pipe);
        for (let i = 0; i < 16; i++) {
          const stripe = box(arena, 0.62, 0.34, 0.08, i % 2 ? '#FACC15' : '#334155',
            -8.1 + i * 1.08, 0.32, -0.92, 0.6);
          stripe.rotation.z = 0.5;
          arena.scene.add(stripe);
        }

        ([0, 1] as const).forEach((team) => {
          const cx = FACE_X[team];
          const color = TEAM_COLORS[team];
          // Face board + blank face (ears, hair tuft, cheeks outline only).
          const board = box(arena, 5.5, 6.1, 0.25, team === 0 ? '#FFF1F2' : '#EFF6FF', cx, 3.35, -0.55, 0.85);
          board.castShadow = false;
          arena.scene.add(board);
          arena.scene.add(box(arena, 5.75, 0.3, 0.32, color, cx, 6.5, -0.5, 0.5));
          const face = sphere(arena, 1, '#FFE3C2', cx, FACE_Y, 0, 0.55);
          face.scale.set(FACE_RX, FACE_RY, 0.42);
          arena.scene.add(face);
          for (const side of [-1, 1]) {
            const ear = sphere(arena, 0.34, '#FFE3C2', cx + side * (FACE_RX + 0.08), FACE_Y - 0.1, 0, 0.55);
            ear.scale.set(0.55, 0.9, 0.4);
            arena.scene.add(ear);
          }
          const hair = sphere(arena, 1, team === 0 ? '#7C2D12' : '#1E3A8A', cx, FACE_Y + FACE_RY - 0.32, 0.02, 0.6);
          hair.scale.set(FACE_RX * 1.02, 0.62, 0.45);
          arena.scene.add(hair);
          const tuft = sphere(arena, 0.3, team === 0 ? '#7C2D12' : '#1E3A8A', cx + 0.5, FACE_Y + FACE_RY + 0.22, 0.05, 0.6);
          tuft.scale.set(1.3, 0.6, 0.5);
          arena.scene.add(tuft);
          // Crane gantry: beam, trolley, cable, claw.
          arena.scene.add(box(arena, 5.9, 0.34, 0.5, '#475569', cx, CRANE_Y + 0.55, 0.75, 0.4));
          for (const side of [-1, 1]) {
            arena.scene.add(box(arena, 0.3, CRANE_Y + 0.4, 0.4, '#64748B',
              cx + side * 2.85, (CRANE_Y + 0.4) / 2, 0.75, 0.45));
          }
          const trolley = box(arena, 0.85, 0.55, 0.75, '#F59E0B', cx, CRANE_Y + 0.2, 0.75, 0.4);
          arena.scene.add(trolley);
          const cable = cyl(arena, 0.035, 0.035, 1, '#334155', cx, CRANE_Y - 0.5, 0.75, 8, 0.4);
          arena.scene.add(cable);
          const claw = new THREE.Group();
          claw.add(box(arena, 0.5, 0.22, 0.4, '#334155', 0, 0, 0, 0.4));
          for (const side of [-1, 1]) {
            const arm = box(arena, 0.1, 0.55, 0.1, '#475569', side * 0.3, -0.32, 0, 0.4);
            arm.rotation.z = side * 0.35;
            claw.add(arm);
          }
          arena.scene.add(claw);
          // 10-second timer bar under the beam.
          const timerTrack = box(arena, 3.4, 0.2, 0.12, '#E2E8F0', cx, 1.42, 0.95, 0.5);
          const timerBar = box(arena, 3.4, 0.22, 0.14, color, cx, 1.42, 0.97, 0.4);
          arena.scene.add(timerTrack, timerBar);
          // Floor buttons the teammates stand on (◀▶ horizontal / ▲▼ vertical).
          const buttons: THREE.Mesh[] = [];
          for (const side of [-1, 1]) {
            const base = cyl(arena, 0.78, 0.9, 0.3, '#475569', cx + side * 2.35, 0.15, 2.6, 20, 0.45);
            const top = cyl(arena, 0.66, 0.72, 0.24, color, cx + side * 2.35, 0.42, 2.6, 20, 0.35);
            arena.scene.add(base, top);
            buttons.push(top);
            const roleLabel = makeLabelSprite(
              arena, side < 0 ? '◀ 左右 ▶' : '▲ 上下 ▼', color, '#FFFFFF', 1.3,
            );
            roleLabel.position.set(cx + side * 2.35, 0.92, 3.45);
            arena.scene.add(roleLabel);
          }
          teams[team] = {
            team, cx, pos: new THREE.Vector2(), featureGroup: null, shadow: null,
            trolley, cable, claw, timerBar, label: null, accuracy: [], placed: [],
            buttons, aiErr: new THREE.Vector2(),
          };
        });
        startFeature(ctx);
      },
      steerAi: () => ({ mx: 0, mz: 0 }),
      update: (ctx, dt, elapsed) => {
        if (phase === 'aim') {
          phaseTimer -= dt;
          const kind = FEATURE_ORDER[featureIdx];
          const target = FEATURE_TARGET[kind];
          for (const t of teams) {
            let dx = 0;
            let dy = 0;
            for (const p of teammatesOf(t.team)) {
              const role = roleOf(p);
              if (p.controlType === 'human') {
                const stick = ctx.sticks.get(p.playerId) ?? { mx: 0, mz: 0 };
                if (role === 'h') dx += THREE.MathUtils.clamp(stick.mx, -1, 1);
                else dy += -THREE.MathUtils.clamp(stick.mz, -1, 1);
              } else {
                // AI teammate drives its axis toward the target (+error).
                const diff = p.aiDifficulty;
                const errScale = diff === 'hard' ? 0.35 : diff === 'normal' ? 0.8 : 1.4;
                const goal = role === 'h'
                  ? target.x + t.aiErr.x * errScale
                  : target.y + t.aiErr.y * errScale;
                const cur = role === 'h' ? t.pos.x : t.pos.y;
                const move = THREE.MathUtils.clamp((goal - cur) * 2.2, -0.85, 0.85);
                if (role === 'h') dx += move; else dy += move;
              }
              // Button depress + bounce while that teammate pushes.
              const pushing = role === 'h' ? Math.abs(dx) > 0.15 : Math.abs(dy) > 0.15;
              const btn = t.buttons[role === 'h' ? 0 : 1];
              btn.position.y += ((pushing ? 0.3 : 0.42) - btn.position.y) * Math.min(1, dt * 14);
              const actor = ctx.actors.find((a) => a.participant.playerId === p.playerId);
              if (actor) {
                actor.group.position.y = 0.55 + (pushing ? Math.abs(Math.sin(elapsed * 10)) * 0.12 : 0);
                actor.headingYaw = 0;
              }
            }
            t.pos.x = THREE.MathUtils.clamp(t.pos.x + dx * MOVE_SPEED * dt, -1.6, 1.6);
            t.pos.y = THREE.MathUtils.clamp(t.pos.y + dy * MOVE_SPEED * dt, -1.7, 1.75);
          }
          if (phaseTimer <= 0) dropFeature(ctx);
        } else if (phase === 'drop') {
          phaseTimer -= dt;
          if (phaseTimer <= 0) landFeature(ctx);
        } else {
          phaseTimer -= dt;
          for (const t of teams) {
            t.placed.forEach((g, i) => {
              g.position.y += Math.sin(elapsed * 6 + i) * 0.0009;
            });
          }
        }

        // Crane + feature + shadow follow each team's aim point.
        for (const t of teams) {
          const fx = t.cx + t.pos.x;
          const fy = FACE_Y + t.pos.y;
          const sway = phase === 'aim' ? Math.sin(elapsed * 2.2 + t.team * 2) * 0.03 : 0;
          t.trolley.position.x = fx;
          const clawY = fy + 0.85;
          t.claw.position.set(fx + sway, clawY, 0.75);
          const cableTop = CRANE_Y - 0.05;
          const cableLen = Math.max(0.15, cableTop - clawY);
          t.cable.scale.y = cableLen;
          t.cable.position.set(fx + sway * 0.5, cableTop - cableLen / 2, 0.75);
          if (t.featureGroup) {
            const dropK = phase === 'drop' ? 1 - Math.max(0, phaseTimer) / 0.65 : 0;
            t.featureGroup.position.set(
              fx + sway * (1 - dropK),
              fy + (phase === 'aim' ? Math.sin(elapsed * 3 + t.team) * 0.03 : 0),
              0.75 - dropK * 0.37,
            );
            t.featureGroup.rotation.z = sway * 1.6 * (1 - dropK);
          }
          if (t.shadow) t.shadow.position.set(fx, fy, 0.32);
          const frac = phase === 'aim' ? Math.max(0, phaseTimer) / FEATURE_TIME : 0;
          t.timerBar.scale.x = Math.max(0.001, frac);
          t.timerBar.position.x = t.cx - 1.7 + (3.4 * frac) / 2;
          t.timerBar.visible = phase === 'aim';
        }
        void dropFrom;
      },
    },
  );
};
