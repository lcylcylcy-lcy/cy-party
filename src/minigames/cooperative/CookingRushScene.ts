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
import { TEAM_COLORS, detectTeamMode, isTeammate } from '../core/teamMode';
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
  // 2v2: both teams race in the same kitchen. The oven/serve counter stay
  // central (equidistant from every spawn corner, so neither team gets a
  // side advantage), but each team has its own oven queue + ready-cake pool
  // inside it, so opponents can never steal a baked cake or fill your queue.
  const teamMode = detectTeamMode(participants) === '2v2';
  const teamName = (t: 0 | 1) => (t === 0 ? '紅隊' : '藍隊');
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
  if (teamMode) {
    // Red/blue side pillars + pennants: one shared oven, two team queues.
    oven.add(box(arena, 0.2, 1.45, 0.1, TEAM_COLORS[0], -0.92, 0.72, 0.66, 0.45));
    oven.add(box(arena, 0.2, 1.45, 0.1, TEAM_COLORS[1], 0.92, 0.72, 0.66, 0.45));
    for (const [tx, tc] of [[-0.92, TEAM_COLORS[0]], [0.92, TEAM_COLORS[1]]] as const) {
      const pennant = cone(arena, 0.2, 0.52, tc, tx, 1.86, 0.55, 4);
      pennant.rotation.z = tx < 0 ? Math.PI / 2 : -Math.PI / 2;
      pennant.scale.z = 0.2;
      oven.add(pennant);
    }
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
  if (teamMode) {
    // Split the front stripe red/blue: either half serves, dishes are
    // credited to the carrier's team.
    serve.add(box(arena, 1.08, 0.26, 0.07, TEAM_COLORS[0], -0.56, 0.48, 0.61, 0.5));
    serve.add(box(arena, 1.08, 0.26, 0.07, TEAM_COLORS[1], 0.56, 0.48, 0.61, 0.5));
  }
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

  // Held-item models carried on a tray in front of the chef's chest.
  // The tray is a child of actor.group, so it follows movement AND heading:
  // you can always see at a glance who is holding dough / a strawberry / cake.
  type HeldKind = Exclude<CarryKind, 'none'>;
  interface CarryVisual {
    group: THREE.Group;
    models: Record<HeldKind, THREE.Group>;
    popTimer: number;
    phase: number;
  }
  function makeBerryModel(): THREE.Group {
    const g = new THREE.Group();
    const body = sphere(arena, 0.3, '#FF2E54', 0, 0.1, 0, 0.3);
    body.scale.set(0.94, 1.16, 0.94);
    const tip = cone(arena, 0.19, 0.34, '#E11D48', 0, -0.2, 0, 12);
    tip.rotation.z = Math.PI; // point down = strawberry silhouette
    const leaves = cone(arena, 0.27, 0.24, '#22C55E', 0, 0.44, 0, 8);
    leaves.rotation.z = Math.PI;
    leaves.scale.y = 0.75;
    const stem = cyl(arena, 0.035, 0.045, 0.26, '#15803D', 0.05, 0.58, 0, 6, 0.7);
    stem.rotation.z = -0.35;
    g.add(body, tip, leaves, stem);
    // pale seed dots on the front face
    for (const [sx, sy] of [[-0.14, 0.22], [0.13, 0.18], [0, 0.02], [-0.16, -0.05], [0.16, -0.08]] as const) {
      const seed = sphere(arena, 0.035, '#FFE4E6', sx, sy, 0.26, 0.4);
      seed.castShadow = false;
      g.add(seed);
    }
    return g;
  }
  function makeDoughModel(): THREE.Group {
    const g = new THREE.Group();
    const lump = sphere(arena, 0.34, '#FDE68A', 0, 0.02, 0, 0.85);
    lump.scale.set(1.18, 0.62, 1.0);
    const flour = sphere(arena, 0.23, '#FFF7ED', -0.05, 0.17, 0.02, 0.95);
    flour.scale.set(1.1, 0.34, 0.95);
    flour.castShadow = false;
    g.add(lump, flour);
    for (const [bx, bz] of [[0.26, 0.16], [-0.3, -0.12]] as const) {
      const bump = sphere(arena, 0.13, '#FCD34D', bx, -0.02, bz, 0.85);
      bump.scale.y = 0.7;
      g.add(bump);
    }
    // little rolling pin resting in front of the dough
    const pin = cyl(arena, 0.065, 0.065, 0.72, '#E7C08A', 0, -0.14, 0.34, 10, 0.7);
    pin.rotation.z = Math.PI / 2;
    g.add(pin);
    return g;
  }
  function makeCakeModel(): THREE.Group {
    const g = new THREE.Group();
    g.add(cyl(arena, 0.36, 0.3, 0.24, '#F9A8D4', 0, 0.0, 0, 18, 0.5));
    g.add(cyl(arena, 0.28, 0.32, 0.2, '#FFF7ED', 0, 0.21, 0, 18, 0.5));
    const icing = torus(arena, 0.27, 0.055, '#FF2E54', 0, 0.32, 0);
    icing.rotation.x = Math.PI / 2;
    g.add(icing, sphere(arena, 0.12, '#E11D48', 0, 0.44, 0, 0.25));
    const leaf = cone(arena, 0.09, 0.16, '#22C55E', 0.1, 0.52, 0, 6);
    leaf.rotation.z = -0.7;
    g.add(leaf);
    return g;
  }
  const carryVisuals = new Map<string, CarryVisual>();
  actors.forEach((actor, i) => {
    const g = new THREE.Group();
    const tray = cyl(arena, 0.46, 0.36, 0.07, '#F8FAFC', 0, -0.3, 0, 20, 0.35);
    const trayRim = torus(arena, 0.45, 0.035, '#CBD5E1', 0, -0.26, 0);
    trayRim.rotation.x = Math.PI / 2;
    g.add(tray, trayRim);
    const models: Record<HeldKind, THREE.Group> = {
      berry: makeBerryModel(),
      dough: makeDoughModel(),
      cake: makeCakeModel(),
    };
    (Object.values(models) as THREE.Group[]).forEach((m) => {
      m.visible = false;
      g.add(m);
    });
    g.position.set(0, 1.04, 0.58); // chest height, in front of the body
    g.visible = false;
    actor.group.add(g);
    carryVisuals.set(actor.participant.playerId, { group: g, models, popTimer: 0, phase: i * 1.7 });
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

  // Pulsing floor rings mark where to go next (needed ingredient / ready cake).
  const stationRingGeo = arena.trackGeometry(new THREE.RingGeometry(0.98, 1.16, 32));
  stationRingGeo.rotateX(-Math.PI / 2);
  const stationRings = new Map<string, { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }>();
  for (const st of stations) {
    const ringMat = arena.trackMaterial(
      new THREE.MeshBasicMaterial({ color: st.color, transparent: true, opacity: 0.25, side: THREE.DoubleSide }),
    );
    const ring = new THREE.Mesh(stationRingGeo, ringMat);
    ring.position.set(st.x, 0.06, st.z);
    arena.scene.add(ring);
    stationRings.set(st.id, { mesh: ring, mat: ringMat });
  }

  const carrying = new Map<string, CarryKind>();
  const scores: Record<string, number> = {};
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();

  // Counts (not booleans): a second strawberry/dough can queue for the next
  // cake instead of leaving its carrier stuck holding an unusable ingredient.
  // Non-team play uses slot 0 only (the original shared oven). In 2v2 each
  // team gets its own queue/ready pool/dish count in the same central oven.
  interface OvenState { berry: number; dough: number; ready: number; dishes: number }
  const ovens: [OvenState, OvenState] = [
    { berry: 0, dough: 0, ready: 0, dishes: 0 },
    { berry: 0, dough: 0, ready: 0, dishes: 0 },
  ];
  const participantById = new Map(participants.map((p) => [p.playerId, p]));
  const teamOf = (pid: string): 0 | 1 =>
    teamMode ? (participantById.get(pid)?.teamIndex ?? 0) : 0;
  const ovenFor = (pid: string): OvenState => ovens[teamOf(pid)];
  let statusMsg: string | null = null;
  let statusTimer = 0;
  function setStatus(msg: string, secs = 1.25): void {
    statusMsg = msg;
    statusTimer = secs;
  }
  let dishesServed = 0;
  function objectiveLabel(): string {
    return teamMode
      ? `紅隊 ${ovens[0].dishes} 份 · 藍隊 ${ovens[1].dishes} 份`
      : `完成蛋糕 ${dishesServed} 份`;
  }
  function ovenStatus(): string {
    if (!teamMode) {
      return ovens[0].ready > 0
        ? `烤箱完成 ${ovens[0].ready} 份蛋糕！快送餐台`
        : `烤箱：${ovens[0].berry > 0 ? '草莓✓' : '缺草莓'} · ${ovens[0].dough > 0 ? '麵糰✓' : '缺麵糰'}`;
    }
    const part = (t: 0 | 1) =>
      ovens[t].ready > 0
        ? `${t === 0 ? '紅' : '藍'}：蛋糕${ovens[t].ready}待送`
        : `${t === 0 ? '紅' : '藍'}：${ovens[t].berry > 0 ? '草莓✓' : '缺草莓'}·${ovens[t].dough > 0 ? '麵糰✓' : '缺麵糰'}`;
    return `烤箱 ${part(0)}｜${part(1)}`;
  }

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
    const cv = carryVisuals.get(pid);
    if (!cv) return;
    (Object.entries(cv.models) as [HeldKind, THREE.Group][]).forEach(([k, m]) => {
      m.visible = k === kind;
    });
    cv.group.visible = kind !== 'none';
    if (kind !== 'none') {
      cv.popTimer = 0.28; // pop-in so the pickup reads instantly
      const actor = actors.find((a) => a.participant.playerId === pid);
      if (actor) {
        arena.spawnBurst(
          actor.group.position.clone().add(new THREE.Vector3(0, 1.15, 0)),
          kind === 'berry' ? '#FF2E54' : kind === 'dough' ? '#FBBF24' : '#F9A8D4',
          7,
        );
      }
    }
  }

  function tryBake(teamIdx: 0 | 1): void {
    const ovenState = ovens[teamIdx];
    while (ovenState.berry > 0 && ovenState.dough > 0) {
      ovenState.berry -= 1;
      ovenState.dough -= 1;
      ovenState.ready += 1;
      arena.spawnBurst(
        new THREE.Vector3(ovenSt.x, 1.35, ovenSt.z),
        teamMode ? TEAM_COLORS[teamIdx] : '#FFD21F',
        14,
      );
      setStatus(
        teamMode
          ? `${teamName(teamIdx)}蛋糕烤好了（${ovenState.ready} 份）！去烤箱拿`
          : `蛋糕烤好了（${ovenState.ready} 份）！去烤箱拿`,
        1.6,
      );
      audioManager.play('star');
    }
  }

  function tryInteractStation(pid: string, px: number, pz: number): void {
    const held = carrying.get(pid) ?? 'none';
    const who = participantById.get(pid);
    const isHuman = who?.controlType === 'human';
    const actor = actors.find((a) => a.participant.playerId === pid);
    const name = who?.name ?? '';
    // Nearest station in range wins, so overlapping radii never pick wrong.
    let st: (typeof stations)[number] | null = null;
    let bestD = 1.75;
    for (const cand of stations) {
      const d = Math.hypot(px - cand.x, pz - cand.z);
      if (d <= bestD) {
        bestD = d;
        st = cand;
      }
    }
    if (!st) {
      if (isHuman && actor) { fxDeny(actor); setStatus('靠近攤位 / 烤箱 / 餐台再按拿取', 0.9); }
      return;
    }

    if (st.id === 'berry' || st.id === 'dough') {
      const kind: HeldKind = st.id;
      const label = kind === 'berry' ? '草莓' : '麵糰';
      if (held === 'cake') {
        if (isHuman && actor) { fxDeny(actor); setStatus('先把蛋糕送到餐台！', 0.9); }
        return;
      }
      if (held === kind) {
        if (isHuman && actor) { fxDeny(actor); setStatus(`手上已經有${label}了`, 0.9); }
        return;
      }
      // Empty hands pick up; holding the other ingredient swaps it, so a
      // wrong pickup is one button press to fix instead of a dead end.
      updateCarryVisual(pid, kind);
      if (actor) fxSuccess(actor, kind === 'berry' ? '#FF2E54' : '#FBBF24', 14, 1.15);
      audioManager.play('item');
      setStatus(held === 'none' ? `${name} 拿起${label}` : `${name} 換成${label}`);
      return;
    }

    if (st.id === 'oven') {
      const ovenState = ovenFor(pid);
      if (held === 'berry' || held === 'dough') {
        const isBerry = held === 'berry';
        const label = isBerry ? '草莓' : '麵糰';
        const queued = isBerry ? ovenState.berry : ovenState.dough;
        if (queued >= 2) {
          if (isHuman && actor) { fxDeny(actor); setStatus(`烤箱${label}已滿，去拿另一種食材`, 1.1); }
          return;
        }
        if (isBerry) ovenState.berry += 1;
        else ovenState.dough += 1;
        updateCarryVisual(pid, 'none');
        // 2v2 personal score is only the cakes you serve (+5 at the counter);
        // ingredient runs feed the team queue but pay no personal points.
        const pts = teamMode ? 0 : queued === 0 ? 2 : 1; // queueing helps, but pays less
        scores[pid] = (scores[pid] ?? 0) + pts;
        audioManager.play('confirm');
        if (actor) fxSuccess(actor, isBerry ? '#FF2E54' : '#FBBF24', 12, 1.0);
        arena.spawnBurst(
          new THREE.Vector3(st.x, 1.05, st.z),
          isBerry ? '#FF2E54' : '#FBBF24',
          12,
        );
        arena.emitEffect('sparkle', new THREE.Vector3(st.x, 1.2, st.z), isBerry ? '#FF2E54' : '#FBBF24');
        setStatus(teamMode ? `${name} 放入${label}` : `${name} 放入${label} +${pts}`);
        tryBake(teamOf(pid));
        return;
      }
      if (held === 'none' && ovenState.ready > 0) {
        ovenState.ready -= 1;
        updateCarryVisual(pid, 'cake');
        if (actor) fxSuccess(actor, '#F9A8D4', 16, 1.15);
        audioManager.play('item');
        setStatus(`${name} 拿起蛋糕，送去餐台！`);
        return;
      }
      if (isHuman && actor) {
        fxDeny(actor);
        const enemyReady = teamMode && ovens[teamOf(pid) === 0 ? 1 : 0].ready > 0;
        setStatus(
          held === 'cake'
            ? '蛋糕要送到前方餐台'
            : enemyReady
              ? `那是${teamName(teamOf(pid) === 0 ? 1 : 0)}的蛋糕，先補自己隊食材`
              : '烤箱還沒烤好，先補食材',
          0.9,
        );
      }
      return;
    }

    if (st.id === 'serve') {
      if (held === 'cake') {
        updateCarryVisual(pid, 'none');
        scores[pid] = (scores[pid] ?? 0) + 5;
        dishesServed += 1;
        ovenFor(pid).dishes += 1;
        audioManager.play('celebrate');
        if (actor) fxSuccess(actor, '#10B981', 16, 1.0);
        arena.spawnBurst(new THREE.Vector3(st.x, 1.15, st.z), '#10B981', 18);
        arena.emitEffect('mg-score', new THREE.Vector3(st.x, 1.3, st.z), '#10B981');
        setStatus(
          teamMode
            ? `${name} 出餐成功 +5（${teamName(teamOf(pid))}共 ${ovenFor(pid).dishes} 份）`
            : `${name} 出餐成功 +5（共 ${dishesServed} 份）`,
          1.5,
        );
      } else if (isHuman && actor) {
        fxDeny(actor);
        setStatus('餐台只收烤好的蛋糕', 0.9);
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
    callbacks.onHudUpdate({
      timeRemainingSec: 0,
      scores: { ...scores },
      // Team mode: no combined teamScore (the objective shows red vs blue
      // dishes; per-team score totals are the outer HUD's job).
      teamScore: teamMode ? undefined : Object.values(scores).reduce((a, b) => a + b, 0),
      objectiveLabel: objectiveLabel(),
      statusTag: teamMode
        ? `時間到！紅隊 ${ovens[0].dishes} 份 · 藍隊 ${ovens[1].dishes} 份`
        : `時間到！共出餐 ${dishesServed} 份`,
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
    if (!running) return;
    timeLeft = Math.max(0, timeLeft - dt);
    if (statusTimer > 0) {
      statusTimer -= dt;
      if (statusTimer <= 0) statusMsg = null;
    }

    const humanNearStation = new Map<string, string>();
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
        const spdMul = diff === 'hard' ? 1.0 : diff === 'normal' ? 0.86 : 0.7;
        // Team coordination: don't fetch an ingredient a teammate is already
        // carrying or the oven already has queued; stage by the oven instead
        // so the finished cake gets grabbed the moment it is ready. In 2v2
        // only the actual teammate counts — racing opponents for the same
        // ingredient is normal play.
        const myOven = ovenFor(pid);
        let othersBerry = 0;
        let othersDough = 0;
        let othersCake = 0;
        for (const [otherId, kind] of carrying) {
          if (otherId === pid) continue;
          if (teamMode) {
            const other = participantById.get(otherId);
            if (!other || !isTeammate(actor.participant, other)) continue;
          }
          if (kind === 'berry') othersBerry += 1;
          else if (kind === 'dough') othersDough += 1;
          else if (kind === 'cake') othersCake += 1;
        }
        let goalId = 'oven';
        let staging = false;
        if (held === 'cake') goalId = 'serve';
        else if (held === 'berry' || held === 'dough') goalId = 'oven';
        else if (myOven.ready > 0 && othersCake === 0) goalId = 'oven';
        else {
          const needBerry = myOven.berry === 0 && othersBerry === 0;
          const needDough = myOven.dough === 0 && othersDough === 0;
          if (needBerry && needDough) {
            // Both missing: take whichever pantry is closer.
            const dBerry = Math.hypot(berrySt.x - actor.group.position.x, berrySt.z - actor.group.position.z);
            const dDough = Math.hypot(doughSt.x - actor.group.position.x, doughSt.z - actor.group.position.z);
            goalId = dBerry <= dDough ? 'berry' : 'dough';
          } else if (needBerry) goalId = 'berry';
          else if (needDough) goalId = 'dough';
          else staging = true;
        }
        const st = stations.find((s2) => s2.id === goalId) ?? stations[0];
        // Approach the front face of each station instead of walking into it.
        let gx = st.x;
        let gz = st.z + (st.id === 'serve' ? -1.2 : 1.2);
        if (staging) {
          if (teamMode) {
            // Wait on your own team's side of the oven, teammates staggered
            // front/back so they don't stack on one spot.
            const ordinal = participants
              .filter((p) => p.teamIndex === actor.participant.teamIndex)
              .findIndex((p) => p.playerId === pid);
            gx = ovenSt.x + (actor.participant.teamIndex === 0 ? -1.7 : 1.7);
            gz = ovenSt.z + (ordinal <= 0 ? 1.1 : 1.85);
          } else {
            const slot = actors.indexOf(actor);
            gx = ovenSt.x + (slot % 2 === 0 ? -1.7 : 1.7);
            gz = ovenSt.z + 1.35;
          }
        }
        const dx = gx - actor.group.position.x;
        const dz = gz - actor.group.position.z;
        const d = Math.hypot(dx, dz) || 1;
        if (d > 0.18) {
          mx = (dx / d) * spdMul;
          mz = (dz / d) * spdMul;
        }
        if (!staging && Math.hypot(st.x - actor.group.position.x, st.z - actor.group.position.z) < 1.6) {
          wantInteract = true;
        }
      }

      // Empty hands run fastest; a finished cake is carried carefully.
      const spd = held === 'cake' ? 5.05 : held === 'none' ? 5.65 : 5.35;
      const rawLen = Math.hypot(mx, mz);
      // Analog deadzone with rescaling: gentle tilt = precise slow walk.
      const len = rawLen <= 0.12 ? 0 : Math.min(1, (rawLen - 0.12) / 0.88);
      let targetVx = 0;
      let targetVz = 0;
      if (len > 0) {
        targetVx = (mx / rawLen) * spd * len;
        targetVz = (mz / rawLen) * spd * len;
        actor.headingYaw = Math.atan2(targetVx, targetVz);
      }
      const blend = 1 - Math.exp(-11 * dt); // frame-rate independent accel
      actor.vx += (targetVx - actor.vx) * blend;
      actor.vz += (targetVz - actor.vz) * blend;

      actor.group.position.x = THREE.MathUtils.clamp(actor.group.position.x + actor.vx * dt, -HALF_W, HALF_W);
      actor.group.position.z = THREE.MathUtils.clamp(actor.group.position.z + actor.vz * dt, -HALF_D, HALF_D);
      // Soft collision: chefs slide around counters/oven instead of through.
      for (const st of stations) {
        const dx = actor.group.position.x - st.x;
        const dz = actor.group.position.z - st.z;
        const d = Math.hypot(dx, dz);
        if (d < 1.04) {
          const push = d > 0.001 ? 1.04 / d : 0;
          actor.group.position.x = st.x + (d > 0.001 ? dx * push : 0);
          actor.group.position.z = st.z + (d > 0.001 ? dz * push : 1.04);
        }
      }
      const speedNow = Math.hypot(actor.vx, actor.vz);
      arena.setActorAnimation(actor, speedNow > 0.55 ? 'run' : 'idle');

      // Held tray pop-in, bob and sway so the ingredient stays readable.
      const cv = carryVisuals.get(pid);
      if (cv && cv.group.visible) {
        if (cv.popTimer > 0) cv.popTimer = Math.max(0, cv.popTimer - dt);
        const pop = cv.popTimer > 0 ? 1 - cv.popTimer / 0.28 : 1;
        const ease = 1 + 2.2 * Math.pow(pop - 1, 3) + 1.2 * Math.pow(pop - 1, 2);
        cv.group.scale.setScalar(Math.max(0.35, ease));
        cv.group.position.y = 1.04 + Math.sin(elapsed * (speedNow > 0.55 ? 10 : 3.5) + cv.phase) * 0.035;
        cv.group.rotation.z = Math.sin(elapsed * 7 + cv.phase) * 0.05 * Math.min(1, speedNow / 4);
        cv.group.rotation.x = Math.min(1, speedNow / 5.5) * 0.1;
      }

      // Proximity prompt: ring lights up only when this press would work.
      let nearActionable = false;
      for (const st of stations) {
        if (Math.hypot(actor.group.position.x - st.x, actor.group.position.z - st.z) > 1.75) continue;
        if (actor.participant.controlType === 'human') humanNearStation.set(pid, st.id);
        if (st.id === 'berry' || st.id === 'dough') nearActionable = held !== 'cake' && held !== st.id;
        else if (st.id === 'oven') {
          const myOven = ovenFor(pid);
          nearActionable =
            (held === 'berry' && myOven.berry < 2) ||
            (held === 'dough' && myOven.dough < 2) ||
            (held === 'none' && myOven.ready > 0);
        } else nearActionable = held === 'cake';
      }
      if (wantInteract) {
        tryInteractStation(pid, actor.group.position.x, actor.group.position.z);
      }
      fxUpdate(actor, dt, elapsed, {
        near: actor.participant.controlType === 'human' && nearActionable,
      });
    }

    // Guide rings: bright pulse on the station the team needs next.
    const anyCakeCarrier = [...carrying.values()].includes('cake');
    const anyIngredientCarrier = [...carrying.values()].some((k) => k === 'berry' || k === 'dough');
    const ringNeed: Record<string, boolean> = {
      berry: teamMode ? ovens.some((o) => o.berry === 0) : ovens[0].berry === 0,
      dough: teamMode ? ovens.some((o) => o.dough === 0) : ovens[0].dough === 0,
      oven: ovens.some((o) => o.ready > 0) || anyIngredientCarrier,
      serve: anyCakeCarrier,
    };
    if (teamMode) {
      // Tint the oven guide ring by whose cake is waiting (purple if both).
      const ovenRing = stationRings.get('oven');
      if (ovenRing) {
        ovenRing.mat.color.set(
          ovens[0].ready > 0 && ovens[1].ready === 0
            ? TEAM_COLORS[0]
            : ovens[1].ready > 0 && ovens[0].ready === 0
              ? TEAM_COLORS[1]
              : '#7C3AED',
        );
      }
    }
    for (const [id, ring] of stationRings) {
      const need = ringNeed[id];
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5.2);
      const humanNear = [...humanNearStation.values()].includes(id);
      ring.mesh.scale.setScalar(humanNear ? 1.2 + pulse * 0.14 : need ? 1 + pulse * 0.1 : 1);
      ring.mat.opacity = humanNear ? 0.95 : need ? 0.45 + pulse * 0.4 : 0.16;
    }

    lastHudEmit += dt;
    if (lastHudEmit >= 0.12) {
      lastHudEmit = 0;
      const teamTotal = Object.values(scores).reduce((a, b) => a + b, 0);
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        teamScore: teamMode ? undefined : teamTotal,
        objectiveLabel: objectiveLabel(),
        statusTag: statusMsg ?? ovenStatus(),
      });
    }

    if (timeLeft <= 0) finishMatch();
  });

  return {
    startPlay: () => {
      running = true;
      // Discard action presses made during the countdown / cover screen.
      for (const [pid, inp] of humanInputs) lastActionCounts.set(pid, inp.actionTriggerCount);
      callbacks.onHudUpdate({
        timeRemainingSec: MATCH_DURATION,
        scores: { ...scores },
        teamScore: teamMode ? undefined : 0,
        objectiveLabel: objectiveLabel(),
        statusTag: teamMode
          ? '2v2 出餐競賽：拿草莓和麵糰放進烤箱！'
          : '拿草莓和麵糰放進烤箱！',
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
