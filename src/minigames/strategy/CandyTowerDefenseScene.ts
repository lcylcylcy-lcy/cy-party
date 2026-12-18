import * as THREE from 'three';
import { audioManager } from '../../audio/AudioManager';
import type { GameSettings } from '../../core/types';
import type {
  MinigameControlInput,
  MinigameParticipant,
  MinigameSceneCallbacks,
  MinigameSceneHandle,
  MinigameScoreEntry,
} from '../core/types';
import { computeTeamTotals, detectTeamMode, isTeammate, SOLO_COLOR } from '../core/teamMode';
import { MinigameArenaBase } from '../scenes/MinigameArenaBase';
import { box, cloud, cone, cyl, flag, hills, lollipop, mat, mushroom, ringTrim, sphere, torus } from '../scenes/DecorKit';

interface SlimeInvader {
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  speed: number;
  points: number;
  active: boolean;
  mesh: THREE.Mesh;
  knockX: number;
  knockZ: number;
  isBoss: boolean;
}

interface CandyTurret {
  x: number;
  z: number;
  ownerId: string | null;
  level: number;
  fireCooldown: number;
  padMat: THREE.MeshStandardMaterial;
  barrel: THREE.Mesh;
}

export function createCandyTowerDefenseScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#1E1B4B',
    skyBottom: '#FDE68A',
    fogColor: '#C4B5FD',
    fov: 46,
  });

  const ARENA_R = 7.8;
  const MATCH_DURATION = 24;

  // --- 1v3 王者模式（非 1v3 時以下倍率全為 1 / 不啟用，行為與亂鬥相同）---
  // 王者優勢（保守取值）：砲塔傷害 ×1.8、建/升級冷卻 0.55s→0.33s、
  // 猛擊範圍 1.85→2.4 / 傷害 1→2 / 冷卻 0.62s→0.45s、移動 +15%、體型 1.2 倍。
  // 不易失衡的原因：一般史萊姆 HP=1，砲塔 ×1.8 多半是溢傷、擊殺節奏不變，
  // 只對後期 HP2 史萊姆與 Boss(HP4) 真正加速；史萊姆/Boss 生成節奏照舊。
  // 城牆存活獎勵是人人一份的非競爭分，王者原始獎勵 ×1.5 補人數差
  // （×外層結算 2 = 等效三人份），擊殺分仍靠上述優勢去搶。
  const is1v3 = detectTeamMode(participants) === '1v3';
  const isSoloP = (p: MinigameParticipant): boolean => is1v3 && !!p.isSolo;
  const soloIds = new Set(participants.filter(isSoloP).map((p) => p.playerId));
  const SOLO_TOWER_DMG_MULT = 1.8;
  const SOLO_BUILD_CD = 0.33;
  const SOLO_SLAM_CD = 0.45;
  const SOLO_SLAM_RANGE = 2.4;
  const SOLO_SLAM_DMG = 2;
  const SOLO_SPEED_MULT = 1.15;
  const SOLO_SCALE = 1.2;
  const SOLO_CITADEL_BONUS_RATE = 1.5;

  // Courtyard & Central Candy Cake Citadel
  const floorGeo = arena.trackGeometry(new THREE.CylinderGeometry(ARENA_R, ARENA_R + 0.5, 0.5, 40));
  const floorMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FEF3C7', roughness: 0.6 }));
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -0.26;
  floor.receiveShadow = true;
  arena.scene.add(floor);

  const cakeBase = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(1.15, 1.3, 1.1, 20)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#F472B6', roughness: 0.35 })),
  );
  cakeBase.position.y = 0.55;
  cakeBase.castShadow = true;
  arena.scene.add(cakeBase);

  const cakeCrown = new THREE.Mesh(
    arena.trackGeometry(new THREE.SphereGeometry(0.45, 14, 10)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FF2E54', roughness: 0.25 })),
  );
  cakeCrown.position.y = 1.32;
  arena.scene.add(cakeCrown);


  // --- Decor: candy kingdom (inside arena only flat paths; props outside r=8) ---
  const outer = cyl(arena, 17, 17.6, 0.55, '#4ADE80', 0, -0.79, 0, 44, 0.9);
  outer.castShadow = false;
  arena.scene.add(outer, ringTrim(arena, ARENA_R + 0.25, '#FF4D8D', -0.02, 0.14));
  arena.scene.add(hills(arena, 25, '#86EFAC', 6));
  arena.scene.add(cloud(arena, -12, 8.6, -10, 1.5), cloud(arena, 12, 9.6, -9, 1.7));
  // flat candy paths from the four gates to the citadel + plaza rings
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const path = box(arena, 1.15, 0.04, 6.1, i % 2 ? '#FBCFE8' : '#FDE68A',
      Math.sin(a) * 4.65, 0.005, Math.cos(a) * 4.65, 0.7);
    path.rotation.y = a;
    path.castShadow = false;
    arena.scene.add(path);
  }
  arena.scene.add(ringTrim(arena, 5.9, '#F9A8D4', 0.01, 0.07));
  // citadel icing: rim ring, drip blobs, door, lit windows, mini flag
  const icing = torus(arena, 1.22, 0.14, '#FFFFFF', 0, 1.08, 0);
  icing.rotation.x = Math.PI / 2;
  arena.scene.add(icing);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    arena.scene.add(sphere(arena, 0.17, '#FFFFFF', Math.cos(a) * 1.24, 0.92, Math.sin(a) * 1.24, 0.4));
  }
  arena.scene.add(box(arena, 0.52, 0.78, 0.12, '#92400E', 0, 0.4, 1.27, 0.7));
  for (const sx of [-1, 1]) {
    const win = box(arena, 0.26, 0.34, 0.1, '#FDE68A', sx * 0.72, 0.72, 1.08, 0.3);
    win.material = mat(arena, '#FDE68A', 0.3, { emissive: '#FACC15', emissiveIntensity: 0.8 });
    win.rotation.y = sx * 0.6;
    arena.scene.add(win);
  }
  const citadelFlag = flag(arena, 0.62, -0.35, '#FF2E54', 0.62);
  citadelFlag.position.y = 1.05;
  arena.scene.add(citadelFlag);
  // castle gate at the back (-Z): twin towers + arch + flag
  for (const sx of [-1, 1]) {
    arena.scene.add(cyl(arena, 0.62, 0.75, 3.1, '#FFF3E0', sx * 1.7, 1.05, -8.9, 14));
    arena.scene.add(cone(arena, 0.92, 1.25, '#FF4D8D', sx * 1.7, 3.2, -8.9, 14));
    arena.scene.add(sphere(arena, 0.17, '#FFD21F', sx * 1.7, 3.95, -8.9, 0.3));
  }
  arena.scene.add(box(arena, 4.1, 0.75, 0.8, '#F9A8D4', 0, 2.85, -8.9, 0.6));
  const gateFlag = flag(arena, 0, -8.9, '#38BDF8', 0.8);
  gateFlag.position.y = 3.2;
  arena.scene.add(gateFlag);
  // lollipop trees + low mushrooms around the outside (front pair stays low)
  arena.scene.add(
    lollipop(arena, -9.2, -3.6, '#FF4D8D', 1.15),
    lollipop(arena, 9.2, -3.6, '#38BDF8', 1.15),
    lollipop(arena, -9.4, 2.6, '#A78BFA', 1.0),
    lollipop(arena, 9.4, 2.6, '#FFB800', 1.0),
  );
  arena.scene.add(mushroom(arena, -6.9, 7.4, '#FF4D6D', 0.85), mushroom(arena, 6.9, 7.4, '#38BDF8', 0.85));

  // 4 Defense Turret Pads around Citadel
  const turretCoords: [number, number][] = [
    [-2.6, -2.6],
    [2.6, -2.6],
    [-2.6, 2.6],
    [2.6, 2.6],
  ];
  const padGeo = arena.trackGeometry(new THREE.CylinderGeometry(0.65, 0.72, 0.14, 16));
  const barrelGeo = arena.trackGeometry(new THREE.CylinderGeometry(0.22, 0.28, 0.7, 12));
  const barrelMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#64748B', metalness: 0.4, roughness: 0.3 }));

  const turrets: CandyTurret[] = turretCoords.map(([tx, tz]) => {
    const padMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.4 }));
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(tx, 0.06, tz);
    arena.scene.add(pad);

    const barrel = new THREE.Mesh(barrelGeo, barrelMat);
    barrel.position.set(tx, 0.42, tz);
    barrel.visible = false;
    // candy-castle tower dressing as barrel children: hidden until built,
    // and it grows automatically with the existing level scale-up.
    const towerBody = cyl(arena, 0.48, 0.56, 0.85, '#FFF3E0', 0, -0.08, 0, 14);
    const towerRoof = cone(arena, 0.68, 0.8, '#FF4D8D', 0, 0.78, 0, 14);
    const towerTip = sphere(arena, 0.15, '#FFD21F', 0, 1.28, 0, 0.3);
    const towerTrim = torus(arena, 0.5, 0.07, '#F472B6', 0, 0.36, 0);
    towerTrim.rotation.x = Math.PI / 2;
    barrel.add(towerBody, towerRoof, towerTip, towerTrim);
    const padRing = ringTrim(arena, 0.78, '#F9A8D4', 0.02, 0.06);
    padRing.position.set(tx, 0.02, tz);
    arena.scene.add(padRing);
    arena.scene.add(barrel);
    return { x: tx, z: tz, ownerId: null, level: 0, fireCooldown: 0, padMat, barrel };
  });

    // Spawn corners match joystick corners (camera looks from +Z, so
  // screen bottom = +Z): P1 bottom-left, P2 bottom-right, P3 top-left, P4 top-right.
const spawnCoords: [number, number, number][] = [
    [-2.0, 0.05, 2.0],
    [2.0, 0.05, 2.0],
    [-2.0, 0.05, -2.0],
    [2.0, 0.05, -2.0],
  ];
  const actors = arena.spawnActors(participants, spawnCoords, 0.88);
  // 王者體型 1.2 倍只放大視覺；砲台/猛擊判定仍以中心距離計。
  actors.forEach((a) => {
    if (isSoloP(a.participant)) a.group.scale.multiplyScalar(SOLO_SCALE);
  });
  // 每位玩家出生象限對應的砲台（挑戰者 AI 分工守各自象限，不搶隊友的台）。
  const preferredPadByPid = new Map<string, number>(
    participants.map((p, idx) => {
      const [sx, , sz] = spawnCoords[idx] ?? [0, 0, 0];
      const padIdx = turretCoords.findIndex(
        ([tx, tz]) => Math.sign(tx) === Math.sign(sx) && Math.sign(tz) === Math.sign(sz),
      );
      return [p.playerId, padIdx] as [string, number];
    }),
  );

  const scores: Record<string, number> = {};
  const attackCooldowns: Record<string, number> = {};
  const killCounts: Record<string, number> = {};
  const pendingSlams: Record<string, boolean> = {};
  const aiMemory = new Map<string, { tx: number; tz: number; timer: number }>();
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();

  participants.forEach((p) => {
    scores[p.playerId] = 0;
    attackCooldowns[p.playerId] = 0;
    killCounts[p.playerId] = 0;
    pendingSlams[p.playerId] = false;
    aiMemory.set(p.playerId, { tx: 0, tz: 0, timer: Math.random() * 0.3 });
    if (p.controlType === 'human') {
      humanInputs.set(p.playerId, { moveX: 0, moveY: 0, actionTriggerCount: 0 });
      lastActionCounts.set(p.playerId, 0);
    }
  });

  const teamScoreLabel = (): string => {
    const [king, challengers] = computeTeamTotals(participants, scores);
    return `👑王者 ${king} vs 挑戰者 ${challengers}`;
  };

  // Slime invaders
  const slimes: SlimeInvader[] = [];
  const slimeGeo = arena.trackGeometry(new THREE.SphereGeometry(0.45, 14, 10));
  const slimeNormalMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#84CC16', roughness: 0.3 }));
  const slimeBossMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#A855F7', roughness: 0.28 }));
  let spawnTimer = 0.5;
  let citadelHp = 100;
  let spawnCount = 0;
  let matchElapsed = 0;
  let statusTag: string | null = null;
  let statusTagTimer = 0;

  function spawnSlime(): void {
    spawnCount += 1;
    // Stratified waves: spawn quadrant rotates (no one corner gets flooded
    // by RNG), and a boss arrives on a readable cadence instead of random
    // streaks. Speed/hp ramp gently as the match goes on.
    const quadrant = spawnCount % 4;
    const ang = quadrant * (Math.PI / 2) + 0.3 + Math.random() * (Math.PI / 2 - 0.6);
    const isBoss = spawnCount % 6 === 0;
    if (isBoss) {
      statusTag = '大史萊姆來了！';
      statusTagTimer = 1.4;
      audioManager.play('confirm');
    }
    const mesh = new THREE.Mesh(slimeGeo, isBoss ? slimeBossMat : slimeNormalMat);
    mesh.scale.setScalar(isBoss ? 1.35 : 0.95);
    const sx = Math.cos(ang) * (ARENA_R - 0.3);
    const sz = Math.sin(ang) * (ARENA_R - 0.3);
    mesh.position.set(sx, 0.38, sz);
    mesh.castShadow = true;
    arena.scene.add(mesh);
    const lateHp = !isBoss && matchElapsed > 15 && spawnCount % 3 === 0 ? 1 : 0;
    slimes.push({
      x: sx,
      z: sz,
      hp: (isBoss ? 4 : 1) + lateHp,
      maxHp: (isBoss ? 4 : 1) + lateHp,
      speed: (isBoss ? 1.12 : 1.72) * (1 + Math.min(0.35, matchElapsed * 0.014)) * (0.92 + Math.random() * 0.16),
      points: isBoss ? 6 : 2 + lateHp,
      active: true,
      mesh,
      knockX: 0,
      knockZ: 0,
      isBoss,
    });
    arena.spawnBurst(mesh.position.clone(), isBoss ? '#A855F7' : '#84CC16', isBoss ? 10 : 5);
  }


  // --- Action-button feedback: ring pulse / squash on success, grey-red
  // ring shake on a failed press (human only), proximity & cooldown ring ---
  interface ActionFx { pulse: number; squash: number; deny: number; denySoundCd: number; baseColor: THREE.Color }
  const actionFx = new Map<string, ActionFx>();
  actors.forEach((a) => actionFx.set(a.participant.playerId, {
    pulse: 0, squash: 0, deny: 0, denySoundCd: 0,
    baseColor: new THREE.Color(a.participant.colorHex),
  }));
  const FX_GREY = new THREE.Color('#94A3B8');
  const FX_WHITE = new THREE.Color('#FFFFFF');
  const FX_RED = new THREE.Color('#EF4444');
  type ActorT = (typeof actors)[number];
  function fxSuccess(actor: ActorT, color: string, count = 12, height = 0.9): void {
    const fx = actionFx.get(actor.participant.playerId);
    if (fx) { fx.pulse = 0.38; fx.squash = 0.34; fx.deny = 0; }
    arena.spawnBurst(actor.group.position.clone().add(new THREE.Vector3(0, height, 0)), color, count);
    arena.spawnBurst(actor.group.position.clone().add(new THREE.Vector3(0, 0.18, 0)), '#FFFFFF', 5);
  }
  function fxShake(actor: ActorT): void {
    const fx = actionFx.get(actor.participant.playerId);
    if (fx) fx.deny = 0.42;
  }
  function fxDeny(actor: ActorT): void {
    // Callers gate this to human players: AI never gets deny prompts/sounds.
    const fx = actionFx.get(actor.participant.playerId);
    if (!fx) return;
    fx.deny = 0.42;
    if (fx.denySoundCd <= 0) { fx.denySoundCd = 0.28; audioManager.play('back'); }
    arena.spawnBurst(actor.group.position.clone().add(new THREE.Vector3(0, 0.35, 0)), '#94A3B8', 5);
  }
  function fxUpdate(
    actor: ActorT, dt: number, elapsed: number,
    opts: { baseScale?: number; readyFrac?: number; near?: boolean } = {},
  ): void {
    const fx = actionFx.get(actor.participant.playerId);
    if (!fx) return;
    fx.pulse = Math.max(0, fx.pulse - dt);
    fx.squash = Math.max(0, fx.squash - dt);
    fx.deny = Math.max(0, fx.deny - dt);
    fx.denySoundCd = Math.max(0, fx.denySoundCd - dt);
    const base = opts.baseScale ?? 1;
    const ringMat = actor.ringMesh.material as THREE.MeshBasicMaterial;
    let scale = base;
    let opacity = 0.92;
    ringMat.color.copy(fx.baseColor);
    if (opts.readyFrac !== undefined && opts.readyFrac < 1) {
      const f = THREE.MathUtils.clamp(opts.readyFrac, 0, 1);
      scale = base * (0.55 + 0.45 * f);
      opacity = 0.3 + 0.62 * f;
      ringMat.color.copy(FX_GREY).lerp(fx.baseColor, f);
    } else if (opts.near) {
      const p = 0.5 + 0.5 * Math.sin(elapsed * 7);
      scale = base * (1.22 + p * 0.14);
      opacity = 1;
      ringMat.color.copy(fx.baseColor).lerp(FX_WHITE, 0.35 + p * 0.3);
    }
    if (fx.pulse > 0) {
      const k = fx.pulse / 0.38;
      scale = base * (1 + k * 0.95);
      opacity = 1;
      ringMat.color.copy(fx.baseColor).lerp(FX_WHITE, k * 0.55);
    }
    actor.ringMesh.position.x = 0;
    if (fx.deny > 0) {
      const k = fx.deny / 0.42;
      scale = base * (0.92 + Math.sin(elapsed * 55) * 0.08 * k);
      opacity = 0.45 + 0.5 * Math.abs(Math.sin(elapsed * 28));
      ringMat.color.copy(Math.sin(elapsed * 28) > 0 ? FX_RED : FX_GREY);
      actor.ringMesh.position.x = Math.sin(elapsed * 70) * 0.09 * k;
    }
    actor.ringMesh.scale.setScalar(scale);
    ringMat.opacity = opacity;
    const root = actor.model.joints.root;
    if (fx.squash > 0) {
      const s = Math.sin((1 - fx.squash / 0.34) * Math.PI);
      root.scale.set(1 - 0.13 * s, 1 + 0.24 * s, 1 - 0.13 * s);
    } else {
      root.scale.set(1, 1, 1);
    }
    root.position.x = fx.deny > 0 ? Math.sin(elapsed * 70) * 0.05 * (fx.deny / 0.42) : 0;
  }

  const cooldownTotals: Record<string, number> = {};
  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let lastHudEmit = 0;

  function awardKill(slime: SlimeInvader, ownerId: string): void {
    slime.active = false;
    slime.mesh.visible = false;
    scores[ownerId] = (scores[ownerId] ?? 0) + slime.points;
    killCounts[ownerId] = (killCounts[ownerId] ?? 0) + 1;
    const who = participants.find((p) => p.playerId === ownerId);
    const whoLabel = who && isSoloP(who) ? `👑王者 ${who.name}` : (who?.name ?? '');
    statusTag = slime.isBoss
      ? `${whoLabel} 打倒大史萊姆 +${slime.points}！`
      : `${whoLabel} +${slime.points}`;
    statusTagTimer = slime.isBoss ? 1.5 : 0.8;
    audioManager.play(slime.isBoss ? 'star' : 'coin');
    arena.emitEffect(
      slime.isBoss ? 'star-gain' : 'mg-score',
      slime.mesh.position.clone(),
      who?.colorHex,
    );
    arena.spawnBurst(slime.mesh.position, slime.isBoss ? '#A855F7' : '#84CC16', slime.isBoss ? 16 : 9);
  }

  arena.camera.position.set(0, 11.8, 12.6);
  arena.camera.lookAt(0, 0.4, 0);

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    // Shared defense bonus if the citadel stands (same for everyone; the
    // ranking still comes from kills, tie-break from kills + turret levels).
    if (citadelHp > 0) {
      const bonus = Math.round(citadelHp / 10);
      participants.forEach((p) => {
        scores[p.playerId] =
          (scores[p.playerId] ?? 0) +
          (isSoloP(p) ? Math.round(bonus * SOLO_CITADEL_BONUS_RATE) : bonus);
      });
    }
    callbacks.onHudUpdate({
      timeRemainingSec: Math.max(0, Math.ceil(timeLeft)),
      scores: { ...scores },
      statusTag: citadelHp > 0 ? `守住了！城牆剩 ${citadelHp}%` : '蛋糕城牆倒了！',
      ...(is1v3 ? { objectiveLabel: teamScoreLabel() } : {}),
    });
    callbacks.onFinish(
      participants.map((p) => ({
        playerId: p.playerId,
        score: scores[p.playerId] ?? 0,
        tieBreaker:
          (killCounts[p.playerId] ?? 0) * 10 +
          turrets.filter((t) => t.ownerId === p.playerId).reduce((sum, t) => sum + t.level, 0),
      })),
    );
  }

  arena.startLoop((elapsed, dt) => {
    if (finished) return;
    if (!running) return;

    dt = Math.min(dt, timeLeft);
    timeLeft = Math.max(0, timeLeft - dt);
    matchElapsed += dt;
    if (statusTagTimer > 0) {
      statusTagTimer -= dt;
      if (statusTagTimer <= 0) statusTag = null;
    }
    spawnTimer -= dt;
    if (spawnTimer <= 0 && slimes.filter((s) => s.active).length < 11) {
      spawnTimer = Math.max(0.72, 1.12 - matchElapsed * 0.018);
      spawnSlime();
    }

    // Turrets target the slime closest to the citadel (the actual threat),
    // aim their barrel at it, and higher levels hit harder, not just faster.
    for (const tur of turrets) {
      if (tur.level <= 0 || !tur.ownerId) continue;
      tur.fireCooldown -= dt;
      let target: SlimeInvader | null = null;
      let bestThreat = Infinity;
      for (const slime of slimes) {
        if (!slime.active) continue;
        if (Math.hypot(slime.x - tur.x, slime.z - tur.z) > 5.6) continue;
        const threat = Math.hypot(slime.x, slime.z) - (slime.isBoss ? 0.8 : 0);
        if (threat < bestThreat) {
          bestThreat = threat;
          target = slime;
        }
      }
      if (target) {
        tur.barrel.rotation.y = Math.atan2(target.x - tur.x, target.z - tur.z);
      }
      if (tur.fireCooldown <= 0 && target) {
        tur.fireCooldown = Math.max(0.8, 1.75 - tur.level * 0.34);
        const soloTower = soloIds.has(tur.ownerId);
        target.hp -= (tur.level >= 3 ? 2 : 1) * (soloTower ? SOLO_TOWER_DMG_MULT : 1);
        // Tracer: burst at muzzle and at impact so shots are readable.
        // 王者砲塔用金色彈道，方便辨認那座 ×1.8 火力塔。
        const tracer = soloTower ? SOLO_COLOR : '#38BDF8';
        arena.spawnBurst(new THREE.Vector3(tur.x, 1.15, tur.z), tracer, 3);
        arena.spawnBurst(target.mesh.position, tracer, 7);
        target.knockX += (target.x / Math.max(1, Math.hypot(target.x, target.z))) * 0.55;
        target.knockZ += (target.z / Math.max(1, Math.hypot(target.x, target.z))) * 0.55;
        if (target.hp <= 0) awardKill(target, tur.ownerId);
      }
    }

    // Move slimes toward center citadel
    for (const s of slimes) {
      if (!s.active) continue;
      const dist = Math.hypot(s.x, s.z) || 1;
      s.x += (-(s.x / dist) * s.speed + s.knockX) * dt;
      s.z += (-(s.z / dist) * s.speed + s.knockZ) * dt;
      const knockDecay = Math.exp(-5 * dt);
      s.knockX *= knockDecay;
      s.knockZ *= knockDecay;
      const squash = 1 + Math.sin(elapsed * 7 + s.x * 2 + s.z) * 0.1;
      s.mesh.scale.set(
        (s.isBoss ? 1.35 : 0.95) * squash,
        (s.isBoss ? 1.35 : 0.95) / squash,
        (s.isBoss ? 1.35 : 0.95) * squash,
      );
      s.mesh.position.set(s.x, 0.38 + Math.abs(Math.sin(elapsed * 6 + s.x)) * 0.14, s.z);
      if (Math.hypot(s.x, s.z) < 1.35) {
        s.active = false;
        s.mesh.visible = false;
        citadelHp = Math.max(0, citadelHp - (s.isBoss ? 16 : 8));
        statusTag = `蛋糕城牆被撞！HP ${citadelHp}%`;
        statusTagTimer = 1.3;
        audioManager.play('fall');
        arena.emitEffect('coin-loss', new THREE.Vector3(0, 1.1, 0), '#FF2E54');
        arena.spawnBurst(new THREE.Vector3(0, 1.0, 0), '#FF2E54', 13);
      }
    }

    // Pad highlight: a pad a human can build/upgrade right now glows.
    for (const tur of turrets) {
      const humanNear = actors.some(
        (a) => a.participant.controlType === 'human' &&
          Math.hypot(a.group.position.x - tur.x, a.group.position.z - tur.z) < 1.0 &&
          (tur.level === 0 || tur.ownerId === a.participant.playerId) && tur.level < 3,
      );
      tur.padMat.emissive.set('#FDE68A');
      tur.padMat.emissiveIntensity = humanNear ? 0.55 + 0.35 * Math.sin(elapsed * 7) : 0;
    }

    // Player movement & slam / turret activation
    for (const actor of actors) {
      const pid = actor.participant.playerId;
      const soloActor = isSoloP(actor.participant);
      const challengerActor = is1v3 && !soloActor;
      const slamRange = soloActor ? SOLO_SLAM_RANGE : 1.85;
      if (attackCooldowns[pid] > 0) attackCooldowns[pid] -= dt;

      let mx = 0;
      let mz = 0;
      let wantAction = false;

      if (actor.participant.controlType === 'human') {
        const inp = humanInputs.get(pid);
        if (inp) {
          mx = inp.moveX;
          mz = inp.moveY;
          const prev = lastActionCounts.get(pid) ?? 0;
          if (inp.actionTriggerCount > prev) {
            lastActionCounts.set(pid, inp.actionTriggerCount);
            wantAction = true;
          }
        }
      } else {
        const diff = actor.participant.aiDifficulty;
        const spdMul = Math.min(
          1,
          (diff === 'hard' ? 0.97 : diff === 'normal' ? 0.85 : 0.66) * (soloActor ? 1.1 : 1),
        );
        const mem = aiMemory.get(pid)!;
        mem.timer -= dt;
        // Re-plan at a human cadence: claim/upgrade a turret when free
        // (nearest empty, or own turret below max), otherwise intercept the
        // slime threatening the citadel most, aiming where it will be.
        const ownTurret = turrets.find((t) => t.ownerId === pid && t.level < 3);
        const emptyTurrets = turrets.filter((t) => t.level === 0);
        const myTurretCount = turrets.filter((t) => t.ownerId === pid).length;
        let tx = mem.tx;
        let tz = mem.tz;
        let hasTarget = true;
        if (mem.timer <= 0) {
          // 王者 AI 重新規劃更快（×0.6），積極建塔/升級/搶第二座。
          mem.timer = (diff === 'hard' ? 0.3 : diff === 'normal' ? 0.5 : 0.85) * (soloActor ? 0.6 : 1);
          // 挑戰者 AI 一人一座分工（上限 1），王者 AI 上限 2 座；
          // 升級永遠只碰自己的塔（candidates 只含空台或 ownTurret），
          // 隊友的塔不會被搶升級（buildable 亦只認 ownerId === pid）。
          const wantsTurret =
            (soloActor || diff !== 'easy' || Math.random() < 0.45) &&
            (emptyTurrets.length > 0 || ownTurret) &&
            // 上限只管搶新台；1v3 升級自己的塔不受上限擋（挑戰者 1 座也要能升滿）。
            (myTurretCount < (challengerActor ? 1 : 2) || (is1v3 && !!ownTurret)) &&
            slimes.filter((sl) => sl.active).length < (soloActor ? 9 : 7);
          let candidates =
            is1v3 && ownTurret && myTurretCount >= (challengerActor ? 1 : 2)
              ? [ownTurret]
              : emptyTurrets.length > 0
                ? emptyTurrets
                : ownTurret
                  ? [ownTurret]
                  : [];
          if (challengerActor && candidates[0]?.level === 0) {
            // 不占隊友出生象限的空台（隊友還沒塔時保留給他）；10 秒後隊友
            // 仍未建才開放，避免空台整場閒置。
            const unreserved = candidates.filter(
              (t) =>
                !participants.some(
                  (other) =>
                    isTeammate(actor.participant, other) &&
                    preferredPadByPid.get(other.playerId) === turrets.indexOf(t) &&
                    !turrets.some((owned) => owned.ownerId === other.playerId),
                ),
            );
            candidates = unreserved.length > 0 ? unreserved : matchElapsed > 10 ? candidates : [];
          }
          if (wantsTurret && candidates.length > 0) {
            let best: (typeof turrets)[number] | null = null;
            let bestD = Infinity;
            for (const t of candidates) {
              // 挑戰者優先守自己象限的砲台，形成分工而非三人擠同一座。
              const homeBonus =
                challengerActor && preferredPadByPid.get(pid) === turrets.indexOf(t) ? 10 : 0;
              const d =
                Math.hypot(t.x - actor.group.position.x, t.z - actor.group.position.z) - homeBonus;
              if (d < bestD) {
                bestD = d;
                best = t;
              }
            }
            if (best) {
              tx = best.x;
              tz = best.z;
            }
          } else {
            let bestS: SlimeInvader | null = null;
            let bestVal = -Infinity;
            for (const slime of slimes) {
              if (!slime.active) continue;
              const distToMe = Math.hypot(slime.x - actor.group.position.x, slime.z - actor.group.position.z);
              const threat = ARENA_R - Math.hypot(slime.x, slime.z);
              const val = threat * (diff === 'easy' ? 0.5 : 1.15) - distToMe * 0.75 + (slime.isBoss ? 1.2 : 0);
              if (val > bestVal) {
                bestVal = val;
                bestS = slime;
              }
            }
            if (bestS) {
              const distC = Math.hypot(bestS.x, bestS.z) || 1;
              const lead = diff === 'hard' ? 0.55 : 0.25;
              tx = bestS.x - (bestS.x / distC) * bestS.speed * lead;
              tz = bestS.z - (bestS.z / distC) * bestS.speed * lead;
            } else {
              hasTarget = false;
            }
          }
          mem.tx = tx;
          mem.tz = tz;
        }
        if (hasTarget) {
          const dx = tx - actor.group.position.x;
          const dz = tz - actor.group.position.z;
          const d = Math.hypot(dx, dz) || 1;
          if (d > 0.32) {
            mx = (dx / d) * spdMul;
            mz = (dz / d) * spdMul;
          }
          // 王者猛擊範圍大，可提早觸發；但目標是砲台時維持近距離才按，
          // 免得還沒踩進建塔範圍就先猛擊吃冷卻。
          const targetIsPad = turrets.some((t) => t.x === tx && t.z === tz);
          if (d < (soloActor && !targetIsPad ? 1.6 : 1.25) && attackCooldowns[pid] <= 0) wantAction = true;
        }
      }

      if (wantAction && attackCooldowns[pid] > 0) {
        if (actor.participant.controlType === 'human') {
          fxDeny(actor);
          statusTag = '冷卻中，等腳下光圈恢復再按';
          statusTagTimer = 0.7;
        }
      } else if (wantAction) {
        // Turret pads: build on empty, upgrade only your own. Standing on
        // someone else's pad falls through to a slam instead of stealing it.
        const pad = turrets.find(
          (tur) => Math.hypot(actor.group.position.x - tur.x, actor.group.position.z - tur.z) < 1.0,
        );
        const buildable = pad && (pad.level === 0 || pad.ownerId === pid) && pad.level < 3;
        if (buildable && !actor.grounded) {
          // No building mid-slam; tell the human instead of silently eating it.
          if (actor.participant.controlType === 'human') {
            fxDeny(actor);
            statusTag = '落地後再建砲塔';
            statusTagTimer = 0.8;
          }
        } else if (buildable) {
          attackCooldowns[pid] = soloActor ? SOLO_BUILD_CD : 0.55;
          cooldownTotals[pid] = attackCooldowns[pid];
          pad.ownerId = pid;
          pad.level = Math.min(3, pad.level + 1);
          pad.padMat.color.set(soloActor ? SOLO_COLOR : actor.participant.colorHex);
          pad.barrel.visible = true;
          pad.barrel.scale.setScalar((0.85 + pad.level * 0.16) * (soloActor ? 1.18 : 1));
          statusTag = `${soloActor ? '👑王者 ' : ''}${actor.participant.name} 砲塔 Lv.${pad.level}！`;
          statusTagTimer = 1.1;
          audioManager.play(pad.level === 1 ? 'gear' : 'shop');
          fxSuccess(actor, actor.participant.colorHex, 15, 0.9);
          arena.emitEffect('item-use', new THREE.Vector3(pad.x, 0.8, pad.z), actor.participant.colorHex);
          arena.spawnBurst(new THREE.Vector3(pad.x, 0.6, pad.z), actor.participant.colorHex, 14);
        } else if (actor.grounded) {
          // Slam: jump now, damage lands with you (timing matters, and the
          // landing shockwave knocks slimes back from the citadel).
          attackCooldowns[pid] = soloActor ? SOLO_SLAM_CD : 0.62;
          cooldownTotals[pid] = attackCooldowns[pid];
          pendingSlams[pid] = true;
          actor.vy = 5.4;
          actor.grounded = false;
          fxSuccess(actor, '#FDE68A', 9, 0.25);
          if (pad && actor.participant.controlType === 'human') {
            statusTag = pad.level >= 3 ? '砲塔已滿級，改為猛擊！' : '這是別人的砲塔，改為猛擊！';
            statusTagTimer = 1.0;
          }
          audioManager.play('jump');
        } else if (actor.participant.controlType === 'human') {
          fxDeny(actor);
          statusTag = '還在空中，落地再猛擊';
          statusTagTimer = 0.8;
        }
      }

      if (!actor.grounded || actor.yOffset > 0) {
        actor.vy -= 18 * dt;
        actor.yOffset += actor.vy * dt;
        if (actor.yOffset <= 0) {
          actor.yOffset = 0;
          actor.vy = 0;
          actor.grounded = true;
          if (pendingSlams[pid]) {
            pendingSlams[pid] = false;
            let hits = 0;
            for (const slime of slimes) {
              if (!slime.active) continue;
              const d = Math.hypot(slime.x - actor.group.position.x, slime.z - actor.group.position.z);
              if (d < slamRange) {
                hits += 1;
                slime.hp -= soloActor ? SOLO_SLAM_DMG : 1;
                const kd = Math.max(0.25, d);
                const knock = soloActor ? 4.2 : 3.4;
                slime.knockX += ((slime.x - actor.group.position.x) / kd) * knock;
                slime.knockZ += ((slime.z - actor.group.position.z) / kd) * knock;
                arena.spawnBurst(slime.mesh.position, '#FFB800', 8);
                if (slime.hp <= 0) awardKill(slime, pid);
              }
            }
            if (hits > 0) {
              arena.emitEffect(
                hits >= 2 ? 'mg-combo' : 'mg-score',
                actor.group.position.clone().add(new THREE.Vector3(0, 0.4, 0)),
                actor.participant.colorHex,
              );
            }
            fxSuccess(actor, hits > 0 ? '#FFB800' : '#94A3B8', hits > 0 ? 15 : 7, 0.25);
            arena.spawnBurst(
              actor.group.position.clone().add(new THREE.Vector3(0, 0.2, 0)),
              hits > 0 ? '#FDE68A' : '#94A3B8',
              hits > 0 ? 14 : 6,
            );
            if (hits >= 1) {
              statusTag = `${soloActor ? '👑王者 ' : ''}${actor.participant.name} 猛擊命中 ${hits} 隻！`;
              statusTagTimer = 1.1;
            } else if (actor.participant.controlType === 'human') {
              statusTag = '猛擊落空，靠近史萊姆再砸';
              statusTagTimer = 0.9;
            }
            audioManager.play('hammer-slam');
          }
        }
      }

      const len = Math.hypot(mx, mz);
      const topSpeed = 5.2 * (soloActor ? SOLO_SPEED_MULT : 1); // 王者 5.2→5.98
      const targetVx = len > 0.05 ? (mx / Math.max(1, len)) * topSpeed * Math.min(1, len) : 0;
      const targetVz = len > 0.05 ? (mz / Math.max(1, len)) * topSpeed * Math.min(1, len) : 0;
      const accel = actor.grounded ? 14 : 6.5;
      actor.vx = THREE.MathUtils.damp(actor.vx, targetVx, accel, dt);
      actor.vz = THREE.MathUtils.damp(actor.vz, targetVz, accel, dt);
      if (len > 0.12) actor.headingYaw = Math.atan2(targetVx, targetVz);
      fxUpdate(actor, dt, elapsed, {
        baseScale: 1.08,
        readyFrac: cooldownTotals[pid] ? 1 - Math.max(0, attackCooldowns[pid]) / cooldownTotals[pid] : 1,
        near: actor.participant.controlType === 'human' && attackCooldowns[pid] <= 0 && (
          turrets.some((tur) =>
            Math.hypot(actor.group.position.x - tur.x, actor.group.position.z - tur.z) < 1.0 &&
            (tur.level === 0 || tur.ownerId === pid) && tur.level < 3) ||
          slimes.some((s) => s.active &&
            Math.hypot(s.x - actor.group.position.x, s.z - actor.group.position.z) < slamRange)
        ),
      });

      actor.group.position.x += actor.vx * dt;
      actor.group.position.z += actor.vz * dt;
      const rad = Math.hypot(actor.group.position.x, actor.group.position.z);
      if (rad > ARENA_R - 0.55) {
        actor.group.position.x *= (ARENA_R - 0.55) / rad;
        actor.group.position.z *= (ARENA_R - 0.55) / rad;
      } else if (rad < 1.55) {
        actor.group.position.x *= 1.55 / Math.max(0.1, rad);
        actor.group.position.z *= 1.55 / Math.max(0.1, rad);
      }
      actor.group.position.y = 0.05 + actor.yOffset;
      arena.setActorAnimation(actor, !actor.grounded ? 'jump' : len > 0.1 ? 'run' : 'idle');
    }

    lastHudEmit += dt;
    if (lastHudEmit >= 0.12) {
      lastHudEmit = 0;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        statusTag: statusTag ?? `蛋糕城牆 HP ${citadelHp}% · 踩砲台啟動，猛擊史萊姆`,
        ...(is1v3 ? { objectiveLabel: teamScoreLabel() } : {}),
      });
    }

    if (timeLeft <= 0 || citadelHp <= 0) finishMatch();
  });

  return {
    startPlay: () => {
      if (running || finished) return;
      running = true;
      for (const [pid, inp] of humanInputs) lastActionCounts.set(pid, inp.actionTriggerCount);
      actors.forEach((a) => {
        a.vx = 0;
        a.vz = 0;
      });
      if (is1v3) {
        callbacks.onHudUpdate({
          timeRemainingSec: MATCH_DURATION,
          scores: { ...scores },
          statusTag: '👑王者 1打3：砲塔更痛、猛擊更強！',
          objectiveLabel: teamScoreLabel(),
        });
      }
    },
    resumeAfterHandoff: () => {},
    setHumanInput: (playerId, input) => {
      humanInputs.set(playerId, input);
    },
    dispose: () => {
      finished = true;
      running = false;
      arena.dispose();
    },
  };
}
