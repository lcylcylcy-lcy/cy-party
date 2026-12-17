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

type CarryKind = 'none' | 'berry' | 'dough' | 'cake';

export function createCookingRushScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#EA580C',
    skyBottom: '#FEF3C7',
    fogColor: '#FED7AA',
    fov: 46,
  });

  const MATCH_DURATION = 24;
  const HALF_W = 5.8;
  const HALF_D = 4.6;

  // Checkered Candy Kitchen Floor
  const floor = new THREE.Mesh(
    arena.trackGeometry(new THREE.BoxGeometry(HALF_W * 2 + 1.2, 0.5, HALF_D * 2 + 1.2)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FFF7ED', roughness: 0.55 })),
  );
  floor.position.y = -0.25;
  floor.receiveShadow = true;
  arena.scene.add(floor);

  // Stations: Berry Pantry (top-left), Dough Pantry (top-right), Oven (center), Serving Counter (front)
  const stations = [
    { id: 'berry', x: -3.8, z: -3.2, color: '#FF2E54' },
    { id: 'dough', x: 3.8, z: -3.2, color: '#F59E0B' },
    { id: 'oven', x: 0, z: -0.6, color: '#7C3AED' },
    { id: 'serve', x: 0, z: 3.4, color: '#10B981' },
  ];
  const stGeo = arena.trackGeometry(new THREE.BoxGeometry(1.75, 0.85, 1.35));
  stations.forEach((st) => {
    const m = new THREE.Mesh(
      stGeo,
      arena.trackMaterial(new THREE.MeshStandardMaterial({ color: st.color, roughness: 0.35 })),
    );
    m.position.set(st.x, 0.42, st.z);
    m.castShadow = true;
    arena.scene.add(m);
  });

  const spawnCoords: [number, number, number][] = [
    [-2.4, 0.05, 1.4],
    [2.4, 0.05, 1.4],
    [-2.4, 0.05, -1.6],
    [2.4, 0.05, -1.6],
  ];
  const actors = arena.spawnActors(participants, spawnCoords, 0.9);

  // Floating carry item prop above each chef
  const carryMeshes = new Map<string, { group: THREE.Group; mat: THREE.MeshStandardMaterial }>();
  const propGeo = arena.trackGeometry(new THREE.SphereGeometry(0.28, 12, 10));
  actors.forEach((actor) => {
    const g = new THREE.Group();
    const mat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.25 }));
    const mesh = new THREE.Mesh(propGeo, mat);
    g.add(mesh);
    g.position.y = 1.65;
    g.visible = false;
    actor.group.add(g);
    carryMeshes.set(actor.participant.playerId, { group: g, mat });
  });

  const carrying = new Map<string, CarryKind>();
  const scores: Record<string, number> = {};
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();

  let ovenHasBerry = false;
  let ovenHasDough = false;
  let bakedCakesReady = 0;
  let dishesServed = 0;

  participants.forEach((p) => {
    carrying.set(p.playerId, 'none');
    scores[p.playerId] = 0;
    if (p.controlType === 'human') {
      humanInputs.set(p.playerId, { moveX: 0, moveY: 0, actionTriggerCount: 0 });
      lastActionCounts.set(p.playerId, 0);
    }
  });

  function updateCarryVisual(pid: string, kind: CarryKind): void {
    carrying.set(pid, kind);
    const cm = carryMeshes.get(pid);
    if (!cm) return;
    if (kind === 'none') {
      cm.group.visible = false;
    } else {
      cm.group.visible = true;
      cm.mat.color.set(kind === 'berry' ? '#FF2E54' : kind === 'dough' ? '#FBBF24' : '#34D399');
    }
  }

  function tryInteractStation(pid: string, px: number, pz: number): void {
    const held = carrying.get(pid) ?? 'none';
    for (const st of stations) {
      if (Math.hypot(px - st.x, pz - st.z) > 1.75) continue;

      if (st.id === 'berry' && held === 'none') {
        updateCarryVisual(pid, 'berry');
        audioManager.play('tap');
        return;
      }
      if (st.id === 'dough' && held === 'none') {
        updateCarryVisual(pid, 'dough');
        audioManager.play('tap');
        return;
      }
      if (st.id === 'oven') {
        if (held === 'berry' && !ovenHasBerry) {
          ovenHasBerry = true;
          updateCarryVisual(pid, 'none');
          scores[pid] = (scores[pid] ?? 0) + 2;
          audioManager.play('confirm');
          arena.spawnBurst(new THREE.Vector3(st.x, 1.0, st.z), '#FF2E54', 8);
          if (ovenHasBerry && ovenHasDough) {
            ovenHasBerry = false;
            ovenHasDough = false;
            bakedCakesReady += 1;
            arena.spawnBurst(new THREE.Vector3(st.x, 1.2, st.z), '#FFD21F', 12);
          }
          return;
        }
        if (held === 'dough' && !ovenHasDough) {
          ovenHasDough = true;
          updateCarryVisual(pid, 'none');
          scores[pid] = (scores[pid] ?? 0) + 2;
          audioManager.play('confirm');
          arena.spawnBurst(new THREE.Vector3(st.x, 1.0, st.z), '#FBBF24', 8);
          if (ovenHasBerry && ovenHasDough) {
            ovenHasBerry = false;
            ovenHasDough = false;
            bakedCakesReady += 1;
            arena.spawnBurst(new THREE.Vector3(st.x, 1.2, st.z), '#FFD21F', 12);
          }
          return;
        }
        if (held === 'none' && bakedCakesReady > 0) {
          bakedCakesReady -= 1;
          updateCarryVisual(pid, 'cake');
          audioManager.play('item');
          return;
        }
      }
      if (st.id === 'serve' && held === 'cake') {
        updateCarryVisual(pid, 'none');
        scores[pid] = (scores[pid] ?? 0) + 5;
        dishesServed += 1;
        audioManager.play('celebrate');
        arena.spawnBurst(new THREE.Vector3(st.x, 1.1, st.z), '#10B981', 12);
        return;
      }
    }
  }

  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let lastHudEmit = 0;

  arena.camera.position.set(0, 11.4, 11.4);
  arena.camera.lookAt(0, 0.4, 0);

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    callbacks.onFinish(
      participants.map((p) => ({
        playerId: p.playerId,
        score: scores[p.playerId] ?? 0,
      })),
    );
  }

  arena.startLoop((_, dt) => {
    if (finished) return;
    if (!running) return;
    timeLeft = Math.max(0, timeLeft - dt);

    for (const actor of actors) {
      const pid = actor.participant.playerId;
      const held = carrying.get(pid) ?? 'none';

      let mx = 0;
      let mz = 0;
      let wantInteract = false;

      if (actor.participant.controlType === 'human') {
        const inp = humanInputs.get(pid);
        if (inp) {
          mx = inp.moveX;
          mz = inp.moveY;
          const prev = lastActionCounts.get(pid) ?? 0;
          if (inp.actionTriggerCount > prev) {
            lastActionCounts.set(pid, inp.actionTriggerCount);
            wantInteract = true;
          }
        }
      } else {
        const diff = actor.participant.aiDifficulty;
        const spdMul = diff === 'hard' ? 1.0 : diff === 'normal' ? 0.85 : 0.68;
        let goalId = 'berry';
        if (held === 'cake') goalId = 'serve';
        else if (held === 'berry' || held === 'dough') goalId = 'oven';
        else if (bakedCakesReady > 0) goalId = 'oven';
        else if (!ovenHasDough) goalId = 'dough';
        else goalId = 'berry';

        const st = stations.find((s) => s.id === goalId) ?? stations[0];
        const dx = st.x - actor.group.position.x;
        const dz = st.z - actor.group.position.z;
        const d = Math.hypot(dx, dz) || 1;
        mx = (dx / d) * spdMul;
        mz = (dz / d) * spdMul;
        if (d < 1.55) wantInteract = true;
      }

      const spd = 5.4;
      const len = Math.hypot(mx, mz);
      if (len > 0.05) {
        actor.vx = (mx / len) * spd * Math.min(1, len);
        actor.vz = (mz / len) * spd * Math.min(1, len);
        actor.headingYaw = Math.atan2(actor.vx, actor.vz);
      } else {
        actor.vx *= 0.8;
        actor.vz *= 0.8;
      }

      actor.group.position.x = THREE.MathUtils.clamp(actor.group.position.x + actor.vx * dt, -HALF_W, HALF_W);
      actor.group.position.z = THREE.MathUtils.clamp(actor.group.position.z + actor.vz * dt, -HALF_D, HALF_D);
      arena.setActorAnimation(actor, len > 0.1 ? 'run' : 'idle');

      if (wantInteract) {
        tryInteractStation(pid, actor.group.position.x, actor.group.position.z);
      }
    }

    lastHudEmit += dt;
    if (lastHudEmit >= 0.12) {
      lastHudEmit = 0;
      const teamTotal = Object.values(scores).reduce((a, b) => a + b, 0);
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        teamScore: teamTotal,
        objectiveLabel: `完成蛋糕 ${dishesServed} 份`,
        statusTag:
          bakedCakesReady > 0
            ? `烤箱完成 ${bakedCakesReady} 份蛋糕！快送餐台`
            : `烤箱：${ovenHasBerry ? '草莓✓' : '缺草莓'} · ${ovenHasDough ? '麵糰✓' : '缺麵糰'}`,
      });
    }

    if (timeLeft <= 0) finishMatch();
  });

  return {
    startPlay: () => {
      running = true;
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
