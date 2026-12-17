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
import {
  barrel,
  box,
  cloudRing,
  cone,
  crate,
  cyl,
  hills,
  mat,
  sphere,
  torus,
} from '../scenes/DecorKit';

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

  // --- Candy-kitchen set dressing (visual only; station positions and the
  // 1.75 interaction radius below are unchanged) ---
  const add = (...objs: THREE.Object3D[]) => objs.forEach((o) => arena.scene.add(o));

  // Patio ground the kitchen sits on, plus distant hills / clouds.
  const patio = cyl(arena, 19, 19, 0.4, '#F2C894', 0, -0.72, -2, 36, 0.9);
  patio.castShadow = false;
  add(patio, hills(arena, 25, '#8FD694', 4), cloudRing(arena, 16, 3, 8));

  // Checkered kitchen floor (canvas texture = one mesh for the whole pattern).
  const checkerCanvas = document.createElement('canvas');
  checkerCanvas.width = 512;
  checkerCanvas.height = 416;
  const cctx = checkerCanvas.getContext('2d');
  if (cctx) {
    const tile = 64;
    for (let ix = 0; ix < 8; ix++) {
      for (let iz = 0; iz < 7; iz++) {
        cctx.fillStyle = (ix + iz) % 2 === 0 ? '#FFF7ED' : '#FBCFE8';
        cctx.fillRect(ix * tile, iz * tile, tile, tile);
      }
    }
    cctx.fillStyle = '#F472B6';
    for (let ix = 0; ix < 8; ix++) {
      for (let iz = 0; iz < 7; iz++) {
        if ((ix + iz) % 2 === 1) {
          cctx.beginPath();
          cctx.arc(ix * tile + tile / 2, iz * tile + tile / 2, 5, 0, Math.PI * 2);
          cctx.fill();
        }
      }
    }
  }
  const checkerTex = arena.trackTexture(new THREE.CanvasTexture(checkerCanvas));
  checkerTex.colorSpace = THREE.SRGBColorSpace;
  checkerTex.anisotropy = 4;
  const floor = new THREE.Mesh(
    arena.trackGeometry(new THREE.BoxGeometry(HALF_W * 2 + 1.2, 0.5, HALF_D * 2 + 1.2)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.55 })),
  );
  floor.position.y = -0.25;
  floor.receiveShadow = true;
  arena.scene.add(floor);

  // Mint rug on the main walkway + a low wooden lip along the front edge.
  const rug = box(arena, 3.6, 0.05, 2.7, '#A7F3D0', 0, 0.03, 1.35, 0.9);
  rug.castShadow = false;
  const frontLip = box(arena, HALF_W * 2 + 1.2, 0.22, 0.28, '#B45309', 0, 0.05, HALF_D + 0.55, 0.8);
  frontLip.castShadow = false;
  add(rug, frontLip);

  // Back wall with teal wainscot, menu boards and bunting (behind the stalls).
  const wall = box(arena, HALF_W * 2 + 1.6, 3.6, 0.35, '#FFEDD5', 0, 1.3, -5.5, 0.85);
  const wainscot = box(arena, HALF_W * 2 + 1.6, 1.0, 0.1, '#0F766E', 0, 0.5, -5.3, 0.7);
  const wallTrim = box(arena, HALF_W * 2 + 1.8, 0.28, 0.5, '#B45309', 0, 3.18, -5.5, 0.8);
  [wall, wainscot, wallTrim].forEach((m) => (m.castShadow = false));
  add(wall, wainscot, wallTrim);
  for (const bx of [-1.7, 1.7]) {
    const board = box(arena, 1.9, 1.05, 0.1, '#134E4A', bx, 2.35, -5.28, 0.6);
    board.castShadow = false;
    const menuCake = cyl(arena, 0.3, 0.34, 0.16, '#FBCFE8', bx, 2.28, -5.2, 16);
    menuCake.rotation.x = Math.PI / 2;
    menuCake.castShadow = false;
    add(board, menuCake);
  }
  const buntColors = ['#FF2E54', '#F59E0B', '#10B981', '#38BDF8', '#A78BFA'];
  buntColors.forEach((color, i) => {
    const pennant = cone(arena, 0.24, 0.55, color, -4.8 + i * 2.4, 2.82, -5.22, 4);
    pennant.rotation.z = Math.PI;
    pennant.scale.z = 0.18;
    pennant.castShadow = false;
    add(pennant);
  });

  // Stations: Berry Pantry (top-left), Dough Pantry (top-right), Oven (center), Serving Counter (front)
  const stations = [
    { id: 'berry', x: -3.8, z: -3.2, color: '#FF2E54' },
    { id: 'dough', x: 3.8, z: -3.2, color: '#F59E0B' },
    { id: 'oven', x: 0, z: -0.6, color: '#7C3AED' },
    { id: 'serve', x: 0, z: 3.4, color: '#10B981' },
  ];
  const [berrySt, doughSt, ovenSt, serveSt] = stations;

  // Shared market-stall shell: wooden counter + striped awning on back poles.
  function stallShell(accent: string): THREE.Group {
    const g = new THREE.Group();
    g.add(box(arena, 2.0, 0.78, 1.2, '#A9713D', 0, 0.39, 0, 0.8)); // counter body
    g.add(box(arena, 2.2, 0.14, 1.4, '#E7C08A', 0, 0.85, 0, 0.7)); // countertop
    g.add(box(arena, 2.02, 0.3, 0.06, accent, 0, 0.5, 0.62, 0.5)); // front sign stripe
    g.add(cyl(arena, 0.055, 0.055, 2.28, '#8A5A33', -0.95, 1.14, -0.52, 8));
    g.add(cyl(arena, 0.055, 0.055, 2.28, '#8A5A33', 0.95, 1.14, -0.52, 8));
    const awning = new THREE.Group();
    awning.position.set(0, 2.12, -0.05);
    awning.rotation.x = 0.3; // slopes down toward the camera (+Z)
    awning.add(box(arena, 2.45, 0.1, 1.65, accent, 0, 0, 0, 0.65));
    awning.add(box(arena, 0.72, 0.12, 1.67, '#FFFFFF', 0, 0.01, 0, 0.65));
    g.add(awning);
    return g;
  }

  // Berry stall: basket of strawberries + a giant strawberry sign on the awning.
  const berryStall = stallShell('#FF2E54');
  const basket = cyl(arena, 0.52, 0.38, 0.42, '#B07A45', -0.35, 1.13, 0.05, 12, 0.85);
  const basketRim = torus(arena, 0.52, 0.06, '#8A5A33', -0.35, 1.34, 0.05);
  basketRim.rotation.x = Math.PI / 2;
  berryStall.add(basket, basketRim);
  for (const [bx, bz] of [[-0.58, 0.18], [-0.14, 0.2], [-0.36, -0.14]] as const) {
    const berry = sphere(arena, 0.21, '#FF2E54', bx, 1.42, bz, 0.35);
    berry.scale.y = 1.2;
    berryStall.add(berry);
  }
  const bigBerry = sphere(arena, 0.34, '#FF2E54', 0.68, 1.28, 0.1, 0.35);
  bigBerry.scale.y = 1.25;
  const berryLeaf = cone(arena, 0.24, 0.3, '#22C55E', 0.68, 1.72, 0.1, 8);
  berryStall.add(bigBerry, berryLeaf);
  berryStall.position.set(berrySt.x, 0, berrySt.z);
  add(berryStall);

  // Dough stall: flour sack, dough balls and a rolling pin.
  const doughStall = stallShell('#F59E0B');
  const sack = sphere(arena, 0.42, '#FEF3C7', -0.58, 1.18, -0.05, 0.9);
  sack.scale.set(1, 0.85, 1);
  const sackTie = torus(arena, 0.2, 0.055, '#D97706', -0.58, 1.48, -0.05);
  sackTie.rotation.x = Math.PI / 2;
  doughStall.add(sack, sackTie);
  for (const [dx, dz, dr] of [[0.28, 0.22, 0.26], [0.72, -0.12, 0.2]] as const) {
    const doughBall = sphere(arena, dr, '#FDE68A', dx, 0.92 + dr * 0.72, dz, 0.85);
    doughBall.scale.y = 0.72;
    doughStall.add(doughBall);
  }
  const pin = cyl(arena, 0.09, 0.09, 0.95, '#E7C08A', 0.42, 1.02, 0.42, 10, 0.7);
  pin.rotation.z = Math.PI / 2;
  pin.rotation.y = 0.35;
  doughStall.add(pin);
  doughStall.position.set(doughSt.x, 0, doughSt.z);
  add(doughStall);

  // Oven: purple range with glowing firebox, chimney smoke and a lidded pot.
  const oven = new THREE.Group();
  oven.add(box(arena, 2.0, 1.45, 1.3, '#6D28D9', 0, 0.72, 0, 0.45)); // body
  oven.add(box(arena, 2.15, 0.16, 1.45, '#4C1D95', 0, 1.5, 0, 0.4)); // hob slab
  oven.add(box(arena, 1.25, 0.85, 0.08, '#2E1065', 0, 0.68, 0.67, 0.35)); // door
  const firebox = new THREE.Mesh(
    arena.trackGeometry(new THREE.BoxGeometry(0.95, 0.55, 0.06)),
    mat(arena, '#FF7A00', 0.4, { emissive: '#FF5500', emissiveIntensity: 1.1 }),
  );
  firebox.position.set(0, 0.68, 0.72);
  oven.add(firebox);
  for (const fx of [-0.26, 0.26]) {
    const flame = cone(arena, 0.17, 0.48, '#FFD21F', fx, 0.62, 0.76, 8);
    flame.castShadow = false;
    oven.add(flame);
  }
  const ovenHandle = cyl(arena, 0.045, 0.045, 1.35, '#E5E7EB', 0, 1.24, 0.78, 8, 0.3);
  ovenHandle.rotation.z = Math.PI / 2;
  oven.add(ovenHandle);
  oven.add(cyl(arena, 0.34, 0.34, 0.07, '#1F2937', 0.45, 1.61, 0.1, 16, 0.4)); // burner
  oven.add(cyl(arena, 0.36, 0.32, 0.34, '#9CA3AF', 0.45, 1.82, 0.1, 14, 0.3)); // pot
  const potLid = sphere(arena, 0.37, '#D1D5DB', 0.45, 1.99, 0.1, 0.3);
  potLid.scale.y = 0.42;
  oven.add(potLid);
  oven.add(cyl(arena, 0.2, 0.24, 1.15, '#7C3AED', -0.68, 2.05, -0.35, 10, 0.5)); // chimney
  oven.add(cone(arena, 0.36, 0.32, '#4C1D95', -0.68, 2.78, -0.35, 10));
  for (const [sx, sy, sr] of [[-0.68, 3.15, 0.26], [-0.5, 3.5, 0.36]] as const) {
    const puff = sphere(arena, sr, '#FFFFFF', sx, sy, -0.35, 0.95);
    puff.castShadow = false;
    puff.scale.y = 0.75;
    oven.add(puff);
  }
  oven.position.set(ovenSt.x, 0, ovenSt.z);
  add(oven);

  // Serving counter (front, kept low): glass cake display + stacked plates.
  const serve = new THREE.Group();
  serve.add(box(arena, 2.2, 0.8, 1.15, '#059669', 0, 0.4, 0, 0.5));
  serve.add(box(arena, 2.4, 0.14, 1.35, '#ECFDF5', 0, 0.87, 0, 0.4));
  serve.add(box(arena, 2.22, 0.26, 0.06, '#FFD21F', 0, 0.48, 0.6, 0.5));
  serve.add(cyl(arena, 0.42, 0.46, 0.3, '#F9A8D4', -0.42, 1.09, 0, 16, 0.5)); // display cake
  serve.add(cyl(arena, 0.34, 0.38, 0.22, '#FFF7ED', -0.42, 1.35, 0, 16, 0.5));
  serve.add(sphere(arena, 0.13, '#FF2E54', -0.42, 1.56, 0, 0.3)); // cherry
  const glass = new THREE.Mesh(
    arena.trackGeometry(new THREE.BoxGeometry(1.05, 0.85, 0.95)),
    mat(arena, '#BAE6FD', 0.15, { transparent: true, opacity: 0.28 }),
  );
  glass.position.set(-0.42, 1.36, 0);
  glass.castShadow = false;
  serve.add(glass);
  serve.add(cyl(arena, 0.34, 0.28, 0.2, '#FFFFFF', 0.62, 1.04, 0.12, 16, 0.35)); // plate stack
  serve.add(cyl(arena, 0.3, 0.3, 0.05, '#E0F2FE', 0.62, 1.17, 0.12, 16, 0.35));
  serve.position.set(serveSt.x, 0, serveSt.z);
  add(serve);

  // Low edge props in the front corners (outside the ±HALF_W movement clamp).
  add(crate(arena, -6.0, 4.5, 0.75, 0.4), barrel(arena, 6.0, 4.45, '#A9713D', 0.85));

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
