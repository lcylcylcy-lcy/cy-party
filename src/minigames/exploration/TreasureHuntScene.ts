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
import { MinigameArenaBase } from '../scenes/MinigameArenaBase';
import { barrel, box, bush, cloud, cone, crate, cyl, flag, ringTrim, sphere, star } from '../scenes/DecorKit';

interface DigMound {
  x: number;
  z: number;
  kind: 'chest' | 'gem' | 'coin' | 'crab';
  points: number;
  active: boolean;
  respawnTimer: number;
  mesh: THREE.Mesh;
  beaconRing: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
}

export function createTreasureHuntScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#0369A1',
    skyBottom: '#FDE68A',
    fogColor: '#BAE6FD',
    fov: 46,
  });

  const ISLAND_R = 7.8;
  const MATCH_DURATION = 24;

  // Tropical sea & golden sand ruin cove
  const sea = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(26, 26, 0.4, 36)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#0EA5E9', roughness: 0.22 })),
  );
  sea.position.y = -0.9;
  arena.scene.add(sea);

  const sand = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(ISLAND_R, ISLAND_R + 0.7, 0.6, 40)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FDE68A', roughness: 0.65 })),
  );
  sand.position.y = -0.25;
  sand.receiveShadow = true;
  arena.scene.add(sand);

  // Ancient stone ruin pillars around cove
  const pillarGeo = arena.trackGeometry(new THREE.BoxGeometry(0.75, 1.8, 0.75));
  const pillarMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.7 }));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const p = new THREE.Mesh(pillarGeo, pillarMat);
    p.position.set(Math.cos(a) * (ISLAND_R - 0.8), 0.9, Math.sin(a) * (ISLAND_R - 0.8));
    p.castShadow = true;
    arena.scene.add(p);
  }

  // Dig mounds
  const mounds: DigMound[] = [];
  const moundGeo = arena.trackGeometry(new THREE.SphereGeometry(0.55, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5));
  const moundMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#D97706', roughness: 0.75 }));
  const ringGeo = arena.trackGeometry(new THREE.RingGeometry(0.58, 0.78, 24));
  ringGeo.rotateX(-Math.PI / 2);

  const pillarSpots: [number, number][] = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    return [Math.cos(a) * (ISLAND_R - 0.8), Math.sin(a) * (ISLAND_R - 0.8)];
  });
  const spawnSpots: [number, number][] = [
    [-2.4, 2.4],
    [2.4, 2.4],
    [-2.4, -2.4],
    [2.4, -2.4],
  ];

  function rollKind(): DigMound['kind'] {
    const roll = Math.random();
    return roll < 0.14 ? 'chest' : roll < 0.42 ? 'gem' : roll < 0.64 ? 'crab' : 'coin';
  }
  function pointsFor(kind: DigMound['kind']): number {
    return kind === 'chest' ? 6 : kind === 'gem' ? 4 : kind === 'coin' ? 2 : -1;
  }

  function placeMound(m: DigMound, avoid: { x: number; z: number }[] = []): void {
    // Fair placement: not stacked on another mound/pillar, not on a spawn
    // corner, and (on respawn) not right under a player for a free dig.
    let bestX = 0;
    let bestZ = 0;
    let bestScore = -1;
    for (let attempt = 0; attempt < 28; attempt++) {
      const r = 1.1 + Math.sqrt(Math.random()) * (ISLAND_R - 2.2);
      const a = Math.random() * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      let minD = 99;
      for (const other of mounds) {
        if (other === m || !other.active) continue;
        minD = Math.min(minD, Math.hypot(x - other.x, z - other.z));
      }
      for (const [px, pz] of pillarSpots) minD = Math.min(minD, Math.hypot(x - px, z - pz));
      for (const [sx, sz] of spawnSpots) minD = Math.min(minD, Math.hypot(x - sx, z - sz) + 0.4);
      for (const av of avoid) minD = Math.min(minD, Math.hypot(x - av.x, z - av.z));
      if (minD > bestScore) {
        bestScore = minD;
        bestX = x;
        bestZ = z;
      }
      if (minD >= 1.55) break;
    }
    m.x = bestX;
    m.z = bestZ;
    m.active = true;
    m.mesh.visible = true;
    m.mesh.scale.setScalar(0.4); // pop-in handled in the loop
    m.mesh.position.set(m.x, 0.04, m.z);
    m.beaconRing.visible = m.kind === 'chest' || m.kind === 'gem';
    m.ringMat.color.set(m.kind === 'chest' ? '#FFD21F' : '#38BDF8');
    m.beaconRing.position.set(m.x, 0.07, m.z);
  }

  for (let i = 0; i < 14; i++) {
    const kind: DigMound['kind'] =
      i < 2 ? 'chest' : i < 6 ? 'gem' : i < 9 ? 'crab' : 'coin';
    const points = kind === 'chest' ? 6 : kind === 'gem' ? 4 : kind === 'coin' ? 2 : -1;
    const mesh = new THREE.Mesh(moundGeo, moundMat);
    mesh.castShadow = true;
    arena.scene.add(mesh);
    const ringMat = arena.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: kind === 'chest' ? '#FFD21F' : '#38BDF8',
        transparent: true,
        opacity: 0.7,
        side: THREE.DoubleSide,
      }),
    );
    const beaconRing = new THREE.Mesh(ringGeo, ringMat);
    arena.scene.add(beaconRing);
    const mound: DigMound = { x: 0, z: 0, kind, points, active: true, respawnTimer: 0, mesh, beaconRing, ringMat };
    placeMound(mound);
    mounds.push(mound);
  }

    // Spawn corners match joystick corners (camera looks from +Z, so
  // screen bottom = +Z): P1 bottom-left, P2 bottom-right, P3 top-left, P4 top-right.
const spawnCoords: [number, number, number][] = [
    [-2.4, 0.05, 2.4],
    [2.4, 0.05, 2.4],
    [-2.4, 0.05, -2.4],
    [2.4, 0.05, -2.4],
  ];
  const actors = arena.spawnActors(participants, spawnCoords, 0.9);

  const scores: Record<string, number> = {};
  let statusMsg: string | null = null;
  let statusTimer = 0;
  function setStatus(msg: string, secs = 1.25): void {
    statusMsg = msg;
    statusTimer = secs;
  }
  const digCooldown = new Map<string, number>();
  const aiTargets = new Map<string, number>(); // mound index per AI
  const aiDigWindup = new Map<string, number>();
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();

  participants.forEach((p) => {
    scores[p.playerId] = 0;
    if (p.controlType === 'human') {
      humanInputs.set(p.playerId, { moveX: 0, moveY: 0, actionTriggerCount: 0 });
      lastActionCounts.set(p.playerId, 0);
    }
  });

  // --- Pirate cove decor: palms, treasure chest, crates/barrels, flags, rocks ---
  // Props hug the island rim or sit in the shallows; foreground (+Z) items stay low.
  arena.scene.add(
    ringTrim(arena, ISLAND_R + 0.6, '#FFFFFF', -0.6, 0.13),
    ringTrim(arena, 9.7, '#7DD3FC', -0.65, 0.08),
  );
  // Distant green islets on the horizon
  const isletL = sphere(arena, 4.5, '#34D399', -16, -0.9, -15, 0.9);
  isletL.scale.y = 0.32;
  const isletR = sphere(arena, 3.8, '#34D399', 15.5, -0.9, -17, 0.9);
  isletR.scale.y = 0.32;
  arena.scene.add(isletL, isletR, cone(arena, 1.6, 2.2, '#1E7A46', -16, 0.6, -15, 9));
  arena.scene.add(cloud(arena, -11, 8.5, -13, 1.25), cloud(arena, 11, 9.5, -14, 1.25));
  // Palm trees: tilted trunk, flattened-sphere fronds, coconuts (back rim only)
  function palm(x: number, z: number, tilt: number): THREE.Group {
    const g = new THREE.Group();
    const trunk = cyl(arena, 0.15, 0.23, 2.7, '#A9713D', 0, 1.35, 0, 9, 0.85);
    trunk.rotation.z = tilt;
    g.add(trunk);
    const topX = -Math.sin(tilt) * 1.35;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const frond = sphere(arena, 0.55, '#2FA85C', topX + Math.cos(a) * 0.78, 2.78, Math.sin(a) * 0.78, 0.7);
      frond.scale.set(1.9, 0.18, 0.45);
      frond.rotation.y = -a;
      g.add(frond);
    }
    g.add(
      sphere(arena, 0.16, '#6B3F1D', topX - 0.18, 2.55, 0.12),
      sphere(arena, 0.16, '#6B3F1D', topX + 0.2, 2.52, -0.1),
    );
    g.position.set(x, -0.25, z);
    return g;
  }
  arena.scene.add(palm(-6.7, -4.3, 0.16), palm(6.8, -3.9, -0.14));
  // Open treasure chest with gold coins on the back rim
  const chest = new THREE.Group();
  const chestLid = box(arena, 1.15, 0.34, 0.8, '#6B3F1D', 0, 0.82, -0.1, 0.75);
  chestLid.rotation.x = -0.2;
  chest.add(
    box(arena, 1.1, 0.65, 0.75, '#8A5A33', 0, 0.33, 0, 0.75),
    chestLid,
    box(arena, 0.22, 0.72, 0.82, '#FFD21F', 0, 0.36, 0, 0.35),
    sphere(arena, 0.14, '#FFD21F', 0, 0.62, 0.45, 0.3),
    sphere(arena, 0.16, '#FFD21F', -0.3, 0.72, 0.08, 0.3),
    sphere(arena, 0.16, '#FFB800', 0.05, 0.78, 0.14, 0.3),
    sphere(arena, 0.16, '#FFD21F', 0.38, 0.7, 0.05, 0.3),
  );
  chest.position.set(-2.9, 0.05, -6.55);
  chest.rotation.y = 0.45;
  arena.scene.add(chest, star(arena, -2.9, 2.1, -6.55, 0.7));
  // Pirate flags on the back rim (black flag gets a white skull dot)
  const pirateFlag = flag(arena, 5.3, -5.1, '#1E293B');
  pirateFlag.add(sphere(arena, 0.15, '#FFFFFF', 0.45, 2.35, 0.1));
  const redFlag = flag(arena, -5.5, -4.9, '#FF2E54');
  redFlag.add(sphere(arena, 0.13, '#FFD21F', 0.45, 2.35, 0.1));
  arena.scene.add(pirateFlag, redFlag);
  arena.scene.add(bush(arena, 3.9, -6.3, '#2FA85C', 0.9));
  // Crates & barrels: low stacks at the front-side rim
  const rimProps: THREE.Group[] = [
    crate(arena, 6.6, 4.4, 0.75, 0.4),
    barrel(arena, 7.5, 2.9, '#A9713D', 0.9),
    barrel(arena, -7.5, 3.1, '#A9713D', 0.9),
    crate(arena, -6.5, 4.5, 0.65, -0.3),
  ];
  for (const prop of rimProps) {
    prop.position.y = -0.18;
    arena.scene.add(prop);
  }
  // Rocks in the shallows around the island (foreground ones low)
  const rockSpots: [number, number, number][] = [
    [-8.8, 1.5, 0.8], [8.9, 0.8, 0.7], [-5.5, 7.2, 0.55], [5.8, 7.0, 0.6],
    [-3.0, -8.7, 0.85], [3.4, -8.5, 0.75], [9.2, -4.5, 0.8],
  ];
  rockSpots.forEach(([rx, rz, rr], i) => {
    const rock = sphere(arena, rr, i % 2 === 0 ? '#94A3B8' : '#CBD5E1', rx, -0.55, rz, 0.9);
    rock.scale.y = 0.55;
    arena.scene.add(rock);
  });
  // Shells scattered on the sand near the rim
  const shellColors = ['#FF8FAB', '#FFFFFF', '#FF8A3D', '#FF8FAB', '#FFFFFF', '#FFD21F'];
  [[-4.8, 5.6], [4.9, 5.4], [-6.2, 1.8], [6.3, 1.2], [-1.8, 6.9], [2.2, 6.8]].forEach(([sx, sz], i) => {
    const shell = sphere(arena, 0.16, shellColors[i], sx, 0.1, sz, 0.5);
    shell.scale.y = 0.4;
    arena.scene.add(shell);
  });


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

  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let lastHudEmit = 0;

  arena.camera.position.set(0, 11.4, 12.2);
  arena.camera.lookAt(0, 0.4, 0);

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    callbacks.onHudUpdate({
      timeRemainingSec: 0,
      scores: { ...scores },
      statusTag: '時間到！',
    });
    callbacks.onFinish(
      participants.map((p) => ({
        playerId: p.playerId,
        score: scores[p.playerId] ?? 0,
      })),
    );
  }

  arena.startLoop((elapsed, dt) => {
    if (finished) return;

    for (const m of mounds) {
      if (m.active) {
        // Highlight the mound a human can dig right now (scale pulse only,
        // so plain mounds never leak coin-vs-crab through a beacon colour).
        const nearHuman = running && actors.some(
          (a) => a.participant.controlType === 'human' &&
            Math.hypot(m.x - a.group.position.x, m.z - a.group.position.z) < 1.2,
        );
        if (nearHuman) {
          m.mesh.scale.setScalar(1.18 + Math.sin(elapsed * 8 + m.x) * 0.07);
        } else if (m.mesh.scale.x < 1) {
          m.mesh.scale.setScalar(Math.min(1, m.mesh.scale.x + dt * 2.6));
        } else if (m.mesh.scale.x > 1) {
          m.mesh.scale.setScalar(1);
        }
        if (m.beaconRing.visible) {
          m.beaconRing.scale.setScalar(1 + Math.sin(elapsed * 5 + m.x) * 0.14);
        }
      } else if (running) {
        m.respawnTimer -= dt;
        if (m.respawnTimer <= 0) {
          // Re-roll what is buried: camping a known chest spot no longer
          // guarantees another chest, and it never reappears under a player.
          m.kind = rollKind();
          m.points = pointsFor(m.kind);
          placeMound(m, actors.map((a) => a.group.position));
        }
      }
    }

    if (!running) return;
    timeLeft = Math.max(0, timeLeft - dt);
    if (statusTimer > 0) {
      statusTimer -= dt;
      if (statusTimer <= 0) statusMsg = null;
    }

    for (const actor of actors) {
      const pid = actor.participant.playerId;
      if (actor.stunTimer > 0) actor.stunTimer -= dt;
      const cooldown = Math.max(0, (digCooldown.get(pid) ?? 0) - dt);
      digCooldown.set(pid, cooldown);

      let mx = 0;
      let mz = 0;
      let wantDig = false;

      if (actor.participant.controlType === 'human') {
        const inp = humanInputs.get(pid);
        if (inp) {
          mx = inp.moveX;
          mz = inp.moveY;
          const prev = lastActionCounts.get(pid) ?? 0;
          if (inp.actionTriggerCount > prev) {
            lastActionCounts.set(pid, inp.actionTriggerCount);
            wantDig = true;
          }
        }
      } else {
        const diff = actor.participant.aiDifficulty;
        const spdMul = diff === 'hard' ? 1.0 : diff === 'normal' ? 0.86 : 0.7;
        // AI only knows what players can see: beacon rings mark chest/gem,
        // plain mounds are unknown (could be coin or crab). No x-ray vision
        // for hard AI; difficulty is speed, targeting and dig reaction.
        const claimed = new Set(
          [...aiTargets.entries()].filter(([id]) => id !== pid).map(([, idx]) => idx),
        );
        let bestIdx = -1;
        let bestVal = -999;
        mounds.forEach((m, idx) => {
          if (!m.active) return;
          const d = Math.hypot(m.x - actor.group.position.x, m.z - actor.group.position.z);
          const visibleValue = m.kind === 'chest' ? 6 : m.kind === 'gem' ? 4 : 1.1;
          const caution = diff === 'hard' ? 0.5 : diff === 'normal' ? 0.25 : 0;
          const v =
            visibleValue - d * 0.42 - (claimed.has(idx) ? 2.4 : 0) -
            (m.beaconRing.visible ? 0 : caution);
          if (v > bestVal) {
            bestVal = v;
            bestIdx = idx;
          }
        });
        if (bestIdx >= 0) {
          aiTargets.set(pid, bestIdx);
          const bestM = mounds[bestIdx];
          const dx = bestM.x - actor.group.position.x;
          const dz = bestM.z - actor.group.position.z;
          const d = Math.hypot(dx, dz) || 1;
          mx = (dx / d) * spdMul;
          mz = (dz / d) * spdMul;
          if (d < 0.95) {
            // Dig windup mirrors a human having to press the button.
            const windup = (aiDigWindup.get(pid) ?? 0) + dt;
            aiDigWindup.set(pid, windup);
            const needed = diff === 'hard' ? 0.12 : diff === 'normal' ? 0.24 : 0.38;
            if (windup >= needed) {
              wantDig = true;
              aiDigWindup.set(pid, 0);
            }
          } else {
            aiDigWindup.set(pid, 0);
          }
        }
      }

      const stunned = actor.stunTimer > 0;
      if (stunned) {
        mx = 0;
        mz = 0;
        // wantDig stays set so a human press while stunned gets feedback.
      }
      const spd = 5.35;
      const rawLen = Math.hypot(mx, mz);
      const len = rawLen <= 0.12 ? 0 : Math.min(1, (rawLen - 0.12) / 0.88);
      let targetVx = 0;
      let targetVz = 0;
      if (len > 0) {
        targetVx = (mx / rawLen) * spd * len;
        targetVz = (mz / rawLen) * spd * len;
        actor.headingYaw = Math.atan2(targetVx, targetVz);
      }
      // Knockback from a crab decays naturally through the same smoothing.
      const blend = 1 - Math.exp(-(stunned ? 3.2 : 11) * dt);
      actor.vx += (targetVx - actor.vx) * blend;
      actor.vz += (targetVz - actor.vz) * blend;
      actor.group.position.x += actor.vx * dt;
      actor.group.position.z += actor.vz * dt;
      const rad = Math.hypot(actor.group.position.x, actor.group.position.z);
      if (rad > ISLAND_R - 0.55) {
        actor.group.position.x *= (ISLAND_R - 0.55) / rad;
        actor.group.position.z *= (ISLAND_R - 0.55) / rad;
      }

      if (wantDig && stunned) {
        if (actor.participant.controlType === 'human') {
          fxDeny(actor);
          setStatus('被螃蟹夾暈了，等一下再挖', 0.9);
        }
      } else if (wantDig && cooldown > 0) {
        if (actor.participant.controlType === 'human') {
          fxDeny(actor);
          setStatus('挖掘冷卻中，等光圈恢復再挖', 0.7);
        }
      } else if (wantDig) {
        digCooldown.set(pid, 0.38);
        // Nearest mound in reach, not first in list order.
        let target: DigMound | null = null;
        let targetD = 1.2;
        for (const m of mounds) {
          if (!m.active) continue;
          const d = Math.hypot(m.x - actor.group.position.x, m.z - actor.group.position.z);
          if (d < targetD) {
            targetD = d;
            target = m;
          }
        }
        if (target) {
          target.active = false;
          target.mesh.visible = false;
          target.beaconRing.visible = false;
          target.respawnTimer =
            target.kind === 'chest' ? 5.0 : target.kind === 'gem' ? 4.2 : 3.4;
          actor.vy = 4.4;
          actor.grounded = false;
          if (target.kind === 'crab') {
            const lost = Math.min(1, scores[pid] ?? 0);
            scores[pid] = Math.max(0, (scores[pid] ?? 0) - 1);
            actor.stunTimer = 0.75;
            // Knocked away from the crab.
            const dx = actor.group.position.x - target.x;
            const dz = actor.group.position.z - target.z;
            const d = Math.hypot(dx, dz) || 1;
            actor.vx = (dx / d) * 3.4;
            actor.vz = (dz / d) * 3.4;
            audioManager.play('fall');
            fxShake(actor);
            arena.spawnBurst(target.mesh.position.clone().add(new THREE.Vector3(0, 0.4, 0)), '#EF4444', 14);
            arena.spawnBurst(actor.group.position.clone().add(new THREE.Vector3(0, 0.5, 0)), '#F97316', 8);
            setStatus(`${actor.participant.name} 挖到螃蟹${lost ? ' -1' : ''}！`);
          } else {
            scores[pid] = (scores[pid] ?? 0) + target.points;
            audioManager.play(target.kind === 'chest' ? 'celebrate' : target.kind === 'gem' ? 'pearl' : 'coin');
            fxSuccess(
              actor,
              target.kind === 'chest' ? '#FFD21F' : target.kind === 'gem' ? '#38BDF8' : '#FDE68A',
              target.kind === 'chest' ? 16 : target.kind === 'gem' ? 13 : 10,
              0.7,
            );
            arena.spawnBurst(
              target.mesh.position.clone().add(new THREE.Vector3(0, 0.45, 0)),
              target.kind === 'chest' ? '#FFD21F' : target.kind === 'gem' ? '#38BDF8' : '#FDE68A',
              target.kind === 'chest' ? 18 : target.kind === 'gem' ? 14 : 10,
            );
            arena.emitEffect(
              target.kind === 'chest' ? 'star-gain' : 'sparkle',
              target.mesh.position.clone().add(new THREE.Vector3(0, 0.7, 0)),
              target.kind === 'chest' ? '#FFD21F' : '#38BDF8',
            );
            const label = target.kind === 'chest' ? '寶箱' : target.kind === 'gem' ? '寶石' : '金幣';
            setStatus(`${actor.participant.name} 挖到${label} +${target.points}！`);
          }
        } else if (actor.participant.controlType === 'human') {
          // Whiff feedback: ring shake + deny sound + dirt puff + reason.
          fxDeny(actor);
          arena.spawnBurst(
            actor.group.position.clone().add(new THREE.Vector3(0, 0.25, 0)),
            '#D97706',
            9,
          );
          setStatus('這裡沒有土堆，靠近土堆再挖', 0.85);
        }
      }

      if (!actor.grounded || actor.yOffset > 0) {
        actor.vy -= 18 * dt;
        actor.yOffset += actor.vy * dt;
        if (actor.yOffset <= 0) {
          actor.yOffset = 0;
          actor.vy = 0;
          actor.grounded = true;
        }
      }
      actor.group.position.y = 0.05 + actor.yOffset;
      fxUpdate(actor, dt, elapsed, {
        readyFrac: 1 - (digCooldown.get(pid) ?? 0) / 0.38,
        near: actor.participant.controlType === 'human' && (digCooldown.get(pid) ?? 0) <= 0 &&
          mounds.some((m) => m.active &&
            Math.hypot(m.x - actor.group.position.x, m.z - actor.group.position.z) < 1.2),
      });
      const speedNow = Math.hypot(actor.vx, actor.vz);
      arena.setActorAnimation(
        actor,
        stunned ? 'fall' : !actor.grounded ? 'jump' : speedNow > 0.55 ? 'run' : 'idle',
      );
    }

    lastHudEmit += dt;
    if (lastHudEmit >= 0.12) {
      lastHudEmit = 0;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        objectiveLabel: '挖土堆找寶藏',
        statusTag: statusMsg ?? '金圈=寶箱 · 藍圈=寶石 · 小心螃蟹',
      });
    }

    if (timeLeft <= 0) finishMatch();
  });

  return {
    startPlay: () => {
      running = true;
      for (const [pid, inp] of humanInputs) lastActionCounts.set(pid, inp.actionTriggerCount);
      callbacks.onHudUpdate({
        timeRemainingSec: MATCH_DURATION,
        scores: { ...scores },
        objectiveLabel: '挖土堆找寶藏',
        statusTag: '金圈=寶箱 · 藍圈=寶石 · 小心螃蟹',
      });
    },
    resumeAfterHandoff: () => {},
    setHumanInput: (playerId, input) => {
      humanInputs.set(playerId, input);
    },
    dispose: () => {
      arena.dispose();
    },
  };
}
