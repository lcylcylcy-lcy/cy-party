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
import { TEAM_COLORS, detectTeamMode, teamLabel } from '../core/teamMode';
import { MinigameArenaBase, type MinigameActor } from './MinigameArenaBase';
import { box, bush, cloud, cone, cyl, flag, hills, mat, ringTrim, sphere, star, tree } from './DecorKit';

/**
 * 割草大作戰 (replaces CoinRush in the 'coin-rush' registry slot).
 * Mow grass tufts into the mower's storage (capacity 10); depositing at
 * your own house scores the stored value, depositing at someone else's
 * house gives the points to that owner. Golden grass is worth 3.
 * 2v2: depositing at a teammate's house also scores for your team
 * (credited to the depositor); depositing at an enemy house gives the
 * points to that house's owner, so the enemy team total still adds up.
 */

const MATCH_DURATION = 50;
const STORAGE_CAPACITY = 10;
const GOLDEN_VALUE = 3;
const TUFT_COUNT = 26;
const BOUND_X = 7.7;
const BOUND_Z = 5.35;
const DEPOSIT_RADIUS = 1.3;
const CUT_RADIUS = 1.0;

// House corners match joystick corners (camera looks from +Z, so screen
// bottom = +Z): P1 bottom-left, P2 bottom-right, P3 top-left, P4 top-right.
const HOUSE_POS: [number, number][] = [
  [-6.5, 4.35],
  [6.5, 4.35],
  [-6.5, -4.35],
  [6.5, -4.35],
];

interface House {
  slot: number;
  ownerId: string;
  teamIndex?: 0 | 1;
  ownerName: string;
  colorHex: string;
  x: number;
  z: number;
  padX: number;
  padZ: number;
  padRing: THREE.Mesh;
}

interface GrassTuft {
  id: number;
  golden: boolean;
  mesh: THREE.Group;
  ring: THREE.Mesh | null;
  sparkle: THREE.Group | null;
  x: number;
  z: number;
  active: boolean;
  respawnTimer: number;
  lifeTimer: number;
  popTimer: number;
}

interface MowerRig {
  group: THREE.Group;
  bagFill: THREE.Mesh;
  barGroup: THREE.Group;
  barFill: THREE.Mesh;
  barFillMat: THREE.MeshBasicMaterial;
  wheels: THREE.Mesh[];
}

interface AiState {
  targetTuftId: number;
  retargetTimer: number;
  homeSlot: number;
  depositThreshold: number;
  decidedTrip: boolean;
  wrongTrip: boolean;
}

export function createLawnMowerScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#2FB9FF',
    skyBottom: '#FFF3C4',
    fogColor: '#A5E3FF',
    fov: 46,
  });

  const teamMode = detectTeamMode(participants);
  const isTeam = teamMode !== null;

  // ---------- Lawn platform with mow stripes ----------
  const surround = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(30, 30, 0.4, 40)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#17A8E8', roughness: 0.3 })),
  );
  surround.position.y = -1.05;
  arena.scene.add(surround);

  const soil = box(arena, BOUND_X * 2 + 1.7, 0.85, BOUND_Z * 2 + 1.7, '#9A6836', 0, -0.46, 0, 0.85);
  arena.scene.add(soil);
  const lawn = box(arena, BOUND_X * 2 + 1.2, 0.22, BOUND_Z * 2 + 1.2, '#3EC95E', 0, -0.08, 0, 0.65);
  lawn.castShadow = false;
  arena.scene.add(lawn);
  // Alternating mow stripes along X.
  const stripeCount = 8;
  const stripeW = (BOUND_X * 2 + 1.2) / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    if (i % 2 === 0) continue;
    const stripe = box(
      arena, stripeW, 0.03, BOUND_Z * 2 + 1.2, '#54D96F',
      -BOUND_X - 0.6 + stripeW * (i + 0.5), 0.045, 0, 0.7,
    );
    stripe.castShadow = false;
    arena.scene.add(stripe);
  }
  // Center flower bed (low, drive-over decor).
  const bed = cyl(arena, 1.15, 1.3, 0.16, '#8A5A33', 0, 0.08, 0, 20, 0.8);
  bed.castShadow = false;
  arena.scene.add(bed);
  const flowerColors = ['#FF4D6D', '#FFD21F', '#FF8FAB', '#A855F7', '#FFFFFF'];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const fx = Math.cos(a) * (i === 0 ? 0 : 0.68);
    const fz = Math.sin(a) * (i === 0 ? 0 : 0.68);
    arena.scene.add(cyl(arena, 0.035, 0.045, 0.34, '#2FA85C', fx, 0.3, fz, 6));
    arena.scene.add(sphere(arena, 0.16, flowerColors[i % flowerColors.length], fx, 0.52, fz, 0.45));
  }

  // Fence + trees around the back/side edges (front kept low).
  const fencePost = (x: number, z: number) => {
    arena.scene.add(box(arena, 0.14, 0.62, 0.14, '#FFF6E3', x, 0.31, z, 0.7));
    arena.scene.add(cone(arena, 0.13, 0.2, '#FFF6E3', x, 0.72, z, 4));
  };
  for (let x = -BOUND_X - 0.35; x <= BOUND_X + 0.36; x += 1.55) {
    fencePost(x, -BOUND_Z - 0.42);
    if (Math.abs(x) > 2.4) fencePost(x, BOUND_Z + 0.42);
  }
  for (let z = -BOUND_Z + 1.1; z <= BOUND_Z - 1.0; z += 1.55) {
    fencePost(-BOUND_X - 0.42, z);
    fencePost(BOUND_X + 0.42, z);
  }
  arena.scene.add(tree(arena, -4.6, -BOUND_Z - 1.15, '#2FA85C', 1.0));
  arena.scene.add(tree(arena, 4.9, -BOUND_Z - 1.05, '#3DBE6C', 0.9));
  arena.scene.add(tree(arena, 0.2, -BOUND_Z - 1.5, '#35B558', 1.15));
  arena.scene.add(bush(arena, -BOUND_X - 0.9, 0.6, '#2FA85C', 0.9));
  arena.scene.add(bush(arena, BOUND_X + 0.9, -0.8, '#35B558', 0.85));
  arena.scene.add(hills(arena, 26, '#6FD68A', 6));
  arena.scene.add(cloud(arena, -11, 9.5, -13, 1.5));
  arena.scene.add(cloud(arena, 12, 10.5, -11, 1.3));
  arena.scene.add(cloud(arena, 0, 12, -16, 1.7));

  // ---------- Houses ----------
  const houses: House[] = [];
  const houseBySlot = new Map<number, House>();

  function buildHouse(p: MinigameParticipant): House {
    const slot = Math.min(Math.max(p.slotIndex, 0), 3);
    const [hx, hz] = HOUSE_POS[slot];
    const toCenter = new THREE.Vector2(-hx, -hz).normalize();
    const padX = hx + toCenter.x * 1.7;
    const padZ = hz + toCenter.y * 1.7;

    // Team mode: roof / flag / deposit pad wear the team colour so both
    // houses of a team read as one side; door + mailbox keep the owner's
    // personal colour.
    const teamColor = isTeam && p.teamIndex !== undefined ? TEAM_COLORS[p.teamIndex] : null;
    const houseColor = teamColor ?? p.colorHex;

    const g = new THREE.Group();
    // Walls, roof, chimney.
    g.add(box(arena, 1.9, 1.35, 1.7, '#FFF6E3', 0, 0.68, 0, 0.75));
    g.add(box(arena, 2.05, 0.16, 1.85, houseColor, 0, 1.42, 0, 0.5));
    const roof = cone(arena, 1.62, 1.05, houseColor, 0, 2.0, 0, 4);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1, 1, 0.88);
    g.add(roof);
    g.add(box(arena, 0.34, 0.7, 0.34, '#C68B4E', 0.55, 2.05, -0.3, 0.8));
    g.add(sphere(arena, 0.2, '#FFFFFF', 0.55, 2.55, -0.3, 0.9));
    // Door (player color) + knob, windows, step.
    g.add(box(arena, 0.58, 0.95, 0.1, p.colorHex, 0, 0.48, 0.88, 0.45));
    g.add(sphere(arena, 0.07, '#FFD21F', 0.18, 0.48, 0.96, 0.3));
    g.add(box(arena, 0.85, 0.12, 0.4, '#E8D9B8', 0, 0.06, 1.05, 0.8));
    for (const wx of [-0.62, 0.62]) {
      g.add(box(arena, 0.46, 0.46, 0.08, '#BDEBFF', wx, 0.92, 0.87, 0.25));
      g.add(box(arena, 0.54, 0.08, 0.1, '#FFFFFF', wx, 0.92, 0.88, 0.6));
      g.add(box(arena, 0.08, 0.54, 0.1, '#FFFFFF', wx, 0.92, 0.88, 0.6));
    }
    // Side window + flower boxes.
    g.add(box(arena, 0.08, 0.46, 0.46, '#BDEBFF', 0.97, 0.92, 0, 0.25));
    g.add(box(arena, 0.5, 0.16, 0.2, '#FF8FAB', -0.62, 0.6, 0.95, 0.6));
    g.add(box(arena, 0.5, 0.16, 0.2, '#FFD21F', 0.62, 0.6, 0.95, 0.6));
    g.position.set(hx, 0.03, hz);
    g.rotation.y = Math.atan2(toCenter.x, toCenter.y);
    arena.scene.add(g);

    // Player flag beside the house + mailbox in owner color.
    const flagObj = flag(
      arena, hx + toCenter.y * 1.35, hz - toCenter.x * 1.35, houseColor, teamColor ? 1.05 : 0.85,
    );
    arena.scene.add(flagObj);
    const mailbox = new THREE.Group();
    mailbox.add(cyl(arena, 0.05, 0.06, 0.55, '#8A5A33', 0, 0.28, 0, 8));
    mailbox.add(box(arena, 0.42, 0.3, 0.55, p.colorHex, 0, 0.72, 0, 0.45));
    mailbox.position.set(padX - toCenter.y * 1.05, 0.03, padZ + toCenter.x * 1.05);
    mailbox.rotation.y = Math.atan2(toCenter.x, toCenter.y);
    arena.scene.add(mailbox);

    // Deposit pad: colored disc + pulsing ring + path stones to the door.
    const pad = cyl(arena, DEPOSIT_RADIUS, DEPOSIT_RADIUS, 0.05, houseColor, padX, 0.06, padZ, 26, 0.55);
    pad.castShadow = false;
    arena.scene.add(pad);
    const padRingGeo = arena.trackGeometry(new THREE.RingGeometry(DEPOSIT_RADIUS - 0.14, DEPOSIT_RADIUS, 30));
    padRingGeo.rotateX(-Math.PI / 2);
    const padRing = new THREE.Mesh(
      padRingGeo,
      arena.trackMaterial(new THREE.MeshBasicMaterial({
        color: houseColor, transparent: true, opacity: 0.85, side: THREE.DoubleSide,
      })),
    );
    padRing.position.set(padX, 0.1, padZ);
    arena.scene.add(padRing);
    for (let i = 1; i <= 2; i++) {
      const sx = padX - toCenter.x * i * 0.55;
      const sz = padZ - toCenter.y * i * 0.55;
      const stone = cyl(arena, 0.3, 0.34, 0.06, '#E8D9B8', sx, 0.06, sz, 12, 0.85);
      stone.castShadow = false;
      arena.scene.add(stone);
    }

    const house: House = {
      slot, ownerId: p.playerId, teamIndex: p.teamIndex, ownerName: p.name, colorHex: houseColor,
      x: hx, z: hz, padX, padZ, padRing,
    };
    houses.push(house);
    houseBySlot.set(slot, house);
    return house;
  }

  participants.forEach(buildHouse);

  // ---------- Actors + mowers ----------
  const spawnCoords: [number, number, number][] = participants.map((p) => {
    const house = houseBySlot.get(Math.min(Math.max(p.slotIndex, 0), 3))!;
    const toCenter = new THREE.Vector2(-house.x, -house.z).normalize();
    return [house.padX + toCenter.x * 0.7, 0.06, house.padZ + toCenter.y * 0.7];
  });
  const actors = arena.spawnActors(participants, spawnCoords, 0.92);

  const mowerRigs = new Map<string, MowerRig>();
  function buildMower(actor: MinigameActor): MowerRig {
    const color = actor.participant.colorHex;
    const g = new THREE.Group();
    // Deck + body + engine, pushed in front of the character (+Z local).
    g.add(box(arena, 0.92, 0.22, 1.05, color, 0, 0.24, 0, 0.4));
    g.add(box(arena, 0.78, 0.16, 0.9, '#2F9E4F', 0, 0.12, 0.02, 0.5));
    g.add(box(arena, 0.5, 0.34, 0.55, '#3A4356', 0, 0.52, 0.08, 0.45));
    g.add(cyl(arena, 0.13, 0.13, 0.16, '#FFD21F', 0, 0.76, 0.08, 12, 0.35));
    g.add(box(arena, 0.6, 0.1, 0.3, '#FFFFFF', 0, 0.42, 0.48, 0.5));
    // Grass catcher bag at the back of the mower; fill rises with storage.
    g.add(box(arena, 0.72, 0.62, 0.34, '#5B6472', 0, 0.55, -0.52, 0.7));
    const bagFill = box(arena, 0.62, 0.52, 0.26, '#35B558', 0, 0.3, -0.52, 0.8);
    bagFill.scale.y = 0.02;
    bagFill.visible = false;
    g.add(bagFill);
    g.add(box(arena, 0.78, 0.09, 0.4, color, 0, 0.9, -0.52, 0.45));
    // Handle bars back toward the character's hands.
    for (const sx of [-0.34, 0.34]) {
      const bar = cyl(arena, 0.04, 0.04, 1.15, '#9AA5B5', sx, 0.62, -0.85, 8, 0.35);
      bar.rotation.x = 0.72;
      g.add(bar);
    }
    const grip = cyl(arena, 0.05, 0.05, 0.78, '#3A4356', 0, 0.98, -1.22, 8, 0.5);
    grip.rotation.z = Math.PI / 2;
    g.add(grip);
    // Wheels.
    const wheels: THREE.Mesh[] = [];
    for (const [wx, wz, wr] of [[-0.5, 0.38, 0.24], [0.5, 0.38, 0.24], [-0.5, -0.38, 0.3], [0.5, -0.38, 0.3]] as const) {
      const wheel = cyl(arena, wr, wr, 0.16, '#232A36', wx, wr, wz, 16, 0.6);
      wheel.rotation.z = Math.PI / 2;
      const hub = cyl(arena, wr * 0.45, wr * 0.45, 0.18, '#FFD21F', wx, wr, wz, 12, 0.35);
      hub.rotation.z = Math.PI / 2;
      g.add(wheel, hub);
      wheels.push(wheel, hub);
    }
    g.position.set(0, 0, 1.05);
    actor.group.add(g);

    // Overhead storage bar (billboarded in the loop).
    const barGroup = new THREE.Group();
    const barBg = new THREE.Mesh(
      arena.trackGeometry(new THREE.BoxGeometry(1.1, 0.2, 0.04)),
      arena.trackMaterial(new THREE.MeshBasicMaterial({ color: '#172554', transparent: true, opacity: 0.72 })),
    );
    barGroup.add(barBg);
    const barFillMat = arena.trackMaterial(new THREE.MeshBasicMaterial({ color: '#35B558' }));
    const barFill = new THREE.Mesh(arena.trackGeometry(new THREE.BoxGeometry(1.0, 0.13, 0.05)), barFillMat);
    barFill.position.z = 0.01;
    barFill.scale.x = 0.001;
    barGroup.add(barFill);
    arena.scene.add(barGroup);

    const rig: MowerRig = { group: g, bagFill, barGroup, barFill, barFillMat, wheels };
    mowerRigs.set(actor.participant.playerId, rig);
    return rig;
  }
  actors.forEach(buildMower);

  // ---------- Grass tufts ----------
  const bladeGeo = arena.trackGeometry(new THREE.ConeGeometry(0.11, 0.72, 6));
  const tuftBaseGeo = arena.trackGeometry(new THREE.CylinderGeometry(0.46, 0.52, 0.07, 14));
  const greenMats = ['#2FA85C', '#35B558', '#4AD968'].map((c) => mat(arena, c, 0.65));
  const tuftBaseMat = mat(arena, '#7FE38B', 0.75);
  const goldBladeMat = mat(arena, '#FFC21F', 0.3, { emissive: '#F59E0B', emissiveIntensity: 0.75 });
  const goldBaseMat = mat(arena, '#FFE066', 0.4, { emissive: '#F59E0B', emissiveIntensity: 0.45 });

  function buildTuftMesh(golden: boolean): THREE.Group {
    const g = new THREE.Group();
    const base = new THREE.Mesh(tuftBaseGeo, golden ? goldBaseMat : tuftBaseMat);
    base.position.y = 0.05;
    base.receiveShadow = true;
    g.add(base);
    const bladeCount = golden ? 8 : 7;
    for (let i = 0; i < bladeCount; i++) {
      const a = (i / bladeCount) * Math.PI * 2 + Math.random() * 0.5;
      const r = i === 0 ? 0 : 0.2 + Math.random() * 0.14;
      const blade = new THREE.Mesh(
        bladeGeo,
        golden ? goldBladeMat : greenMats[i % greenMats.length],
      );
      blade.position.set(Math.cos(a) * r, 0.38, Math.sin(a) * r);
      blade.rotation.set(Math.sin(a) * 0.32, 0, Math.cos(a) * 0.32);
      blade.scale.setScalar(0.85 + Math.random() * 0.45);
      blade.castShadow = true;
      g.add(blade);
    }
    if (golden) {
      const sparkle = star(arena, 0, 1.15, 0, 0.55, '#FFE066');
      g.add(sparkle);
      const ring = ringTrim(arena, 0.62, '#FFC21F', 0.09, 0.05);
      g.add(ring);
    }
    return g;
  }

  const tufts: GrassTuft[] = [];

  function placeTuft(t: GrassTuft): void {
    let bestX = 0;
    let bestZ = 0;
    let bestScore = -Infinity;
    for (let attempt = 0; attempt < 18; attempt++) {
      const cx = (Math.random() * 2 - 1) * (BOUND_X - 1.1);
      const cz = (Math.random() * 2 - 1) * (BOUND_Z - 0.9);
      let nearest = Infinity;
      for (const h of houses) {
        nearest = Math.min(nearest, Math.hypot(cx - h.x, cz - h.z) - 0.6);
        nearest = Math.min(nearest, Math.hypot(cx - h.padX, cz - h.padZ) - 0.4);
      }
      for (const actor of actors) {
        nearest = Math.min(nearest, Math.hypot(cx - actor.group.position.x, cz - actor.group.position.z));
      }
      for (const other of tufts) {
        if (other !== t && other.active) {
          nearest = Math.min(nearest, Math.hypot(cx - other.x, cz - other.z) * 0.9);
        }
      }
      nearest = Math.min(nearest, Math.hypot(cx, cz) - 0.7); // keep flower bed clear-ish
      if (nearest > bestScore) {
        bestScore = nearest;
        bestX = cx;
        bestZ = cz;
      }
      if (nearest > 1.55) break;
    }
    t.x = bestX;
    t.z = bestZ;
    t.mesh.position.set(bestX, 0.03, bestZ);
    t.active = true;
    t.popTimer = 0.28;
    t.mesh.visible = true;
    t.mesh.scale.setScalar(0.2);
  }

  for (let i = 0; i < TUFT_COUNT; i++) {
    const mesh = buildTuftMesh(false);
    arena.scene.add(mesh);
    const tuft: GrassTuft = {
      id: i, golden: false, mesh, ring: null, sparkle: null,
      x: 0, z: 0, active: false, respawnTimer: 0, lifeTimer: 0, popTimer: 0,
    };
    tufts.push(tuft);
    placeTuft(tuft);
    tuft.mesh.scale.setScalar(1);
    tuft.popTimer = 0;
  }
  // One golden tuft slot, spawned periodically.
  const goldenMesh = buildTuftMesh(true);
  goldenMesh.visible = false;
  arena.scene.add(goldenMesh);
  const goldenTuft: GrassTuft = {
    id: TUFT_COUNT, golden: true, mesh: goldenMesh, ring: null, sparkle: null,
    x: 0, z: 0, active: false, respawnTimer: 5 + Math.random() * 4, lifeTimer: 0, popTimer: 0,
  };
  tufts.push(goldenTuft);

  // ---------- Match state ----------
  const scores: Record<string, number> = {};
  const storedCount: Record<string, number> = {};
  const storedValue: Record<string, number> = {};
  const totalCut: Record<string, number> = {};
  const boostCooldowns: Record<string, number> = {};
  const fullPromptCooldowns: Record<string, number> = {};
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();
  const aiStates = new Map<string, AiState>();

  const rollThreshold = (diff: string) =>
    diff === 'hard' ? STORAGE_CAPACITY : diff === 'normal' ? 8 + Math.floor(Math.random() * 3) : 6 + Math.floor(Math.random() * 5);

  participants.forEach((p) => {
    scores[p.playerId] = 0;
    storedCount[p.playerId] = 0;
    storedValue[p.playerId] = 0;
    totalCut[p.playerId] = 0;
    boostCooldowns[p.playerId] = 0;
    fullPromptCooldowns[p.playerId] = 0;
    if (p.controlType === 'human') {
      humanInputs.set(p.playerId, { moveX: 0, moveY: 0, actionTriggerCount: 0 });
      lastActionCounts.set(p.playerId, 0);
    } else {
      aiStates.set(p.playerId, {
        targetTuftId: -1,
        retargetTimer: Math.random() * 0.4,
        homeSlot: Math.min(Math.max(p.slotIndex, 0), 3),
        depositThreshold: rollThreshold(p.aiDifficulty),
        decidedTrip: false,
        wrongTrip: false,
      });
    }
  });

  const humanParticipants = participants.filter((p) => p.controlType === 'human');
  const multiHumanMode = humanParticipants.length > 1;

  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let lastHudEmit = 0;
  let hudStatusTag: string | null = null;
  let statusTagTimer = 0;

  actors.forEach((actor, idx) => {
    const sp = spawnCoords[idx] ?? [0, 0.06, 0];
    actor.group.position.set(sp[0], sp[1], sp[2]);
    actor.headingYaw = Math.atan2(-sp[0], -sp[2]);
    actor.ringMesh.scale.setScalar(actor.participant.controlType === 'human' ? 1.18 : 0.95);
    arena.setActorAnimation(actor, 'idle');
  });

  arena.camera.position.set(0, 13.4, 13.2);
  arena.camera.lookAt(0, 0.2, 0.2);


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

  const boostTrailCds: Record<string, number> = {};

  function setStatus(tag: string, seconds: number): void {
    hudStatusTag = tag;
    statusTagTimer = seconds;
  }

  function ownHouse(actor: MinigameActor): House {
    return houseBySlot.get(Math.min(Math.max(actor.participant.slotIndex, 0), 3))!;
  }

  // ---------- AI ----------
  function steerAi(actor: MinigameActor, dt: number): { mx: number; mz: number; wantBoost: boolean } {
    const pid = actor.participant.playerId;
    const diff = actor.participant.aiDifficulty;
    const state = aiStates.get(pid)!;
    const pos = actor.group.position;
    const stored = storedCount[pid];
    const diffFactor = diff === 'hard' ? 1.0 : diff === 'normal' ? 0.86 : 0.68;

    const mustDeposit =
      stored >= STORAGE_CAPACITY ||
      stored >= state.depositThreshold ||
      (stored > 0 && timeLeft < 7);
    if (mustDeposit && stored > 0) {
      if (!state.decidedTrip) {
        state.decidedTrip = true;
        // Occasionally drive to the wrong house (more often on easy). In
        // team mode "wrong" means an enemy house — a teammate's house is
        // a correct deposit, never a mistake.
        const wrongChance = diff === 'hard' ? 0.04 : diff === 'normal' ? 0.12 : 0.26;
        const wrongHouses = isTeam
          ? houses.filter((h) => h.teamIndex !== actor.participant.teamIndex)
          : houses.filter((h) => h.ownerId !== pid);
        state.wrongTrip = wrongHouses.length > 0 && Math.random() < wrongChance;
        if (state.wrongTrip) {
          state.homeSlot = wrongHouses[Math.floor(Math.random() * wrongHouses.length)].slot;
        }
      }
      // Correct trip: head for the nearest own-team house (re-evaluated
      // every frame, so the AI may switch to the teammate's closer pad).
      let home = ownHouse(actor);
      if (state.wrongTrip) {
        home = houseBySlot.get(state.homeSlot) ?? home;
      } else if (isTeam) {
        let bestD = Infinity;
        for (const h of houses) {
          if (h.teamIndex !== actor.participant.teamIndex) continue;
          const d = Math.hypot(h.padX - pos.x, h.padZ - pos.z);
          if (d < bestD) {
            bestD = d;
            home = h;
          }
        }
      }
      const dx = home.padX - pos.x;
      const dz = home.padZ - pos.z;
      const d = Math.hypot(dx, dz) || 1;
      return {
        mx: (dx / d) * (0.7 + diffFactor * 0.3),
        mz: (dz / d) * (0.7 + diffFactor * 0.3),
        wantBoost: stored >= STORAGE_CAPACITY && d > 4 && diff !== 'easy',
      };
    }
    state.decidedTrip = false;
    state.wrongTrip = false;

    state.retargetTimer -= dt;
    let target = tufts.find((t) => t.id === state.targetTuftId && t.active) ?? null;
    if (!target || state.retargetTimer <= 0) {
      state.retargetTimer = diff === 'hard' ? 0.4 : diff === 'normal' ? 0.7 : 1.1;
      // Golden grass is only noticed within a perception radius, so the
      // AI does not beeline across the lawn the moment it spawns.
      const goldenPerception = diff === 'hard' ? 9 : diff === 'normal' ? 6.5 : 4.5;
      let bestScore = -Infinity;
      for (const t of tufts) {
        if (!t.active) continue;
        const dist = Math.hypot(t.x - pos.x, t.z - pos.z);
        if (t.golden && dist > goldenPerception) continue;
        let claimed = 0;
        for (const other of actors) {
          if (other === actor) continue;
          if (aiStates.get(other.participant.playerId)?.targetTuftId === t.id) claimed += 2.2;
          const od = Math.hypot(t.x - other.group.position.x, t.z - other.group.position.z);
          if (od < dist - 1.4) claimed += 1.4;
        }
        const value = t.golden ? GOLDEN_VALUE : 1;
        const score = value * 5 - dist * (diff === 'hard' ? 0.75 : 1.0) - claimed + Math.random() * 1.2;
        if (score > bestScore) {
          bestScore = score;
          target = t;
        }
      }
      state.targetTuftId = target?.id ?? -1;
    }
    if (!target) {
      // Nothing to mow: drift toward the middle.
      const d = Math.hypot(pos.x, pos.z) || 1;
      return { mx: (-pos.x / d) * 0.5, mz: (-pos.z / d) * 0.5, wantBoost: false };
    }
    const dx = target.x - pos.x;
    const dz = target.z - pos.z;
    const d = Math.hypot(dx, dz) || 1;
    return {
      mx: (dx / d) * (0.7 + diffFactor * 0.3),
      mz: (dz / d) * (0.7 + diffFactor * 0.3),
      wantBoost: target.golden && d > 2.5 && d < 5 && diff === 'hard',
    };
  }

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    callbacks.onHudUpdate({ timeRemainingSec: 0, scores: { ...scores }, statusTag: '時間到！' });
    callbacks.onFinish(
      participants.map((p) => ({
        playerId: p.playerId,
        score: scores[p.playerId] ?? 0,
        tieBreaker: totalCut[p.playerId] ?? 0,
      })),
    );
  }

  function storageObjective(): string | null {
    if (timeLeft <= 6 && running) {
      return isTeam ? '⏰ 快回自隊房子卸草！沒卸的不算分' : '⏰ 快回家卸草！沒卸的不算分';
    }
    if (humanParticipants.length === 1) {
      const pid = humanParticipants[0].playerId;
      const full = storedCount[pid] >= STORAGE_CAPACITY;
      const goHome = isTeam ? '回自隊房子卸草' : '回家卸草';
      return `🌿 儲存 ${storedCount[pid]}/${STORAGE_CAPACITY}${full ? ` 滿了！${goHome}` : ''}`;
    }
    return isTeam
      ? '🌿 2v2：卸進自隊房子得分，跑錯隊送分給敵隊！'
      : '🌿 割草裝滿回家卸貨，跑錯家分數送人！';
  }

  arena.startLoop((elapsed, dt) => {
    if (finished) return;

    // Camera: mostly fixed so all four houses stay readable; slight drift
    // toward a lone human.
    let camX = 0;
    if (humanParticipants.length === 1) {
      const human = actors.find((a) => a.participant.controlType === 'human');
      if (human) camX = human.group.position.x * 0.16;
    }
    arena.camera.position.lerp(
      new THREE.Vector3(camX, multiHumanMode ? 14.2 : 13.4, multiHumanMode ? 13.8 : 13.0),
      1 - Math.exp(-4 * dt),
    );
    arena.camera.lookAt(camX, 0.2, 0.2);

    // Ambient animation: tuft sway/pop, pad ring pulse, storage bars.
    for (const t of tufts) {
      if (!t.active) continue;
      if (t.popTimer > 0) {
        t.popTimer -= dt;
        const k = 1 - Math.max(0, t.popTimer) / 0.28;
        t.mesh.scale.setScalar(0.2 + 0.8 * k);
      } else {
        t.mesh.rotation.z = Math.sin(elapsed * 2.2 + t.id * 1.7) * 0.045;
        if (t.golden) {
          const pulse = 1 + Math.sin(elapsed * 5) * 0.08;
          t.mesh.scale.setScalar(pulse);
        }
      }
    }
    houses.forEach((h, i) => {
      const s = 1 + Math.sin(elapsed * 3 + i * 1.3) * 0.05;
      h.padRing.scale.set(s, 1, s);
    });
    for (const actor of actors) {
      const rig = mowerRigs.get(actor.participant.playerId)!;
      const stored = storedCount[actor.participant.playerId];
      const frac = stored / STORAGE_CAPACITY;
      rig.barGroup.position.copy(actor.group.position).add(new THREE.Vector3(0, 2.3, 0));
      rig.barGroup.quaternion.copy(arena.camera.quaternion);
      rig.barGroup.visible = stored > 0;
      rig.barFill.scale.x = Math.max(0.001, frac);
      rig.barFill.position.x = -0.5 + frac * 0.5;
      const full = stored >= STORAGE_CAPACITY;
      rig.barFillMat.color.set(full ? (Math.sin(elapsed * 10) > 0 ? '#FF3B30' : '#FF9500') : '#35B558');
      rig.bagFill.visible = stored > 0;
      rig.bagFill.scale.y = Math.max(0.02, frac);
      rig.bagFill.position.y = 0.3 + 0.26 * frac;
    }

    if (!running) return;

    dt = Math.min(dt, timeLeft);
    timeLeft = Math.max(0, timeLeft - dt);
    if (statusTagTimer > 0) {
      statusTagTimer -= dt;
      if (statusTagTimer <= 0) hudStatusTag = null;
    }

    // Golden grass lifecycle: occasional spawn with a callout, limited life.
    if (!goldenTuft.active) {
      goldenTuft.respawnTimer -= dt;
      if (goldenTuft.respawnTimer <= 0 && timeLeft > 8) {
        placeTuft(goldenTuft);
        goldenTuft.lifeTimer = 10;
        setStatus('✨ 金色草出現了！一份抵 3 分', 2.0);
        arena.spawnBurst(new THREE.Vector3(goldenTuft.x, 0.9, goldenTuft.z), '#FFC21F', 16);
        arena.emitEffect('sparkle', new THREE.Vector3(goldenTuft.x, 0.9, goldenTuft.z), '#FFC21F');
        if (humanParticipants.length > 0) audioManager.play('star');
      }
    } else {
      goldenTuft.lifeTimer -= dt;
      if (goldenTuft.lifeTimer <= 0) {
        goldenTuft.active = false;
        goldenTuft.mesh.visible = false;
        goldenTuft.respawnTimer = 7 + Math.random() * 5;
      }
    }
    for (const t of tufts) {
      if (!t.golden && !t.active) {
        t.respawnTimer -= dt;
        if (t.respawnTimer <= 0) placeTuft(t);
      }
    }

    // ----- Movement -----
    for (const actor of actors) {
      const pid = actor.participant.playerId;
      const isHuman = actor.participant.controlType === 'human';
      let mx = 0;
      let mz = 0;
      let wantBoost = false;
      if (isHuman) {
        const input = humanInputs.get(pid) ?? { moveX: 0, moveY: 0, actionTriggerCount: 0 };
        const prevAction = lastActionCounts.get(pid) ?? 0;
        wantBoost = input.actionTriggerCount > prevAction;
        lastActionCounts.set(pid, input.actionTriggerCount);
        mx = input.moveX;
        mz = input.moveY;
      } else {
        const ai = steerAi(actor, dt);
        mx = ai.mx;
        mz = ai.mz;
        wantBoost = ai.wantBoost;
      }

      if (actor.boostTimer > 0) actor.boostTimer -= dt;
      const prevBoostCd = boostCooldowns[pid];
      if (boostCooldowns[pid] > 0) boostCooldowns[pid] -= dt;
      if (fullPromptCooldowns[pid] > 0) fullPromptCooldowns[pid] -= dt;
      if (isHuman && prevBoostCd > 0 && boostCooldowns[pid] <= 0) {
        // Ready ping: ring flash + soft sound the moment sprint recharges.
        fxSuccess(actor, actor.participant.colorHex, 6, 0.25);
        audioManager.play('switch');
      }

      const boostMoveLen = Math.hypot(mx, mz);
      if (wantBoost && boostCooldowns[pid] <= 0 && isHuman && boostMoveLen <= 0.08) {
        // Stationary sprint used to burn the cooldown and move nowhere;
        // keep the charge and tell the player to push the stick first.
        fxDeny(actor);
        setStatus('推動搖桿再按衝刺！', 0.9);
      } else if (wantBoost && boostCooldowns[pid] <= 0) {
        boostCooldowns[pid] = 2.2;
        actor.boostTimer = Math.max(actor.boostTimer, 0.55);
        if (isHuman) audioManager.play('boost');
        fxSuccess(actor, actor.participant.colorHex, 13, 0.35);
        arena.emitEffect('sparkle', actor.group.position.clone().add(new THREE.Vector3(0, 0.5, 0)), actor.participant.colorHex);
      } else if (wantBoost && isHuman) {
        fxDeny(actor);
        setStatus(`衝刺冷卻中（${Math.max(0, boostCooldowns[pid]).toFixed(1)} 秒）`, 0.7);
      }

      // Speed trail while boosting.
      if (actor.boostTimer > 0) {
        boostTrailCds[pid] = (boostTrailCds[pid] ?? 0) - dt;
        if (boostTrailCds[pid] <= 0) {
          boostTrailCds[pid] = 0.055;
          arena.spawnBurst(
            actor.group.position.clone().add(new THREE.Vector3(
              -Math.sin(actor.headingYaw) * 0.7, 0.28, -Math.cos(actor.headingYaw) * 0.7,
            )),
            '#A7F3D0',
            3,
          );
        }
      }

      // A fuller mower is a touch heavier.
      const loadFactor = 1 - storedCount[pid] * 0.008;
      const speed = (actor.boostTimer > 0 ? 8.4 : 5.9) * loadFactor;
      const moveLen = Math.hypot(mx, mz);
      const targetVx = moveLen > 0.08 ? (mx / Math.max(1, moveLen)) * speed * Math.min(1, moveLen) : 0;
      const targetVz = moveLen > 0.08 ? (mz / Math.max(1, moveLen)) * speed * Math.min(1, moveLen) : 0;
      actor.vx = THREE.MathUtils.damp(actor.vx, targetVx, 11, dt);
      actor.vz = THREE.MathUtils.damp(actor.vz, targetVz, 11, dt);
      if (moveLen > 0.12) actor.headingYaw = Math.atan2(targetVx, targetVz);

      actor.group.position.x += actor.vx * dt;
      actor.group.position.z += actor.vz * dt;
      actor.group.position.x = THREE.MathUtils.clamp(actor.group.position.x, -BOUND_X, BOUND_X);
      actor.group.position.z = THREE.MathUtils.clamp(actor.group.position.z, -BOUND_Z, BOUND_Z);
      // Houses are solid; the deposit pad sits clear of the walls.
      for (const h of houses) {
        const dx = actor.group.position.x - h.x;
        const dz = actor.group.position.z - h.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 1.28) {
          actor.group.position.x = h.x + (dx / d) * 1.28;
          actor.group.position.z = h.z + (dz / d) * 1.28;
        }
      }
      actor.group.position.y = 0.06;

      const spd = Math.hypot(actor.vx, actor.vz);
      fxUpdate(actor, dt, elapsed, {
        baseScale: isHuman ? 1.18 : 0.95,
        readyFrac: 1 - Math.max(0, boostCooldowns[pid]) / 2.2,
        near: isHuman && boostCooldowns[pid] <= 0,
      });
      arena.setActorAnimation(actor, spd > 3.6 ? 'run' : spd > 0.45 ? 'walk' : 'idle');
      // Spin mower wheels with travel speed.
      const rig = mowerRigs.get(pid)!;
      for (const wheel of rig.wheels) wheel.rotateY(spd * dt * 2.4);
    }

    // Soft separation so mowers don't stack.
    for (let i = 0; i < actors.length; i++) {
      for (let j = i + 1; j < actors.length; j++) {
        const a = actors[i].group.position;
        const b = actors[j].group.position;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 0.95) {
          const push = (0.95 - d) * 0.5;
          a.x -= (dx / d) * push;
          a.z -= (dz / d) * push;
          b.x += (dx / d) * push;
          b.z += (dz / d) * push;
        }
      }
    }

    // ----- Mowing -----
    for (const t of tufts) {
      if (!t.active) continue;
      let winner: MinigameActor | null = null;
      let winnerD2 = Infinity;
      let fullBlocker: MinigameActor | null = null;
      for (const actor of actors) {
        // The mower deck leads the character; measure from the deck.
        const fx = actor.group.position.x + Math.sin(actor.headingYaw) * 0.95;
        const fz = actor.group.position.z + Math.cos(actor.headingYaw) * 0.95;
        const d2 = (fx - t.x) ** 2 + (fz - t.z) ** 2;
        if (d2 > CUT_RADIUS * CUT_RADIUS) continue;
        if (storedCount[actor.participant.playerId] >= STORAGE_CAPACITY) {
          fullBlocker = actor;
          continue;
        }
        if (d2 < winnerD2) {
          winnerD2 = d2;
          winner = actor;
        }
      }
      if (!winner) {
        // A full mower rolls over grass without cutting it (but does not
        // block another player from cutting the same tuft).
        if (
          fullBlocker &&
          fullBlocker.participant.controlType === 'human' &&
          fullPromptCooldowns[fullBlocker.participant.playerId] <= 0
        ) {
          fullPromptCooldowns[fullBlocker.participant.playerId] = 2.5;
          setStatus(
            `${fullBlocker.participant.name} 儲存滿了！${isTeam ? '回自隊房子卸草' : '回家卸草'}`,
            1.6,
          );
          audioManager.play('hit');
        }
        continue;
      }
      const pid = winner.participant.playerId;
      t.active = false;
      t.mesh.visible = false;
      if (t.golden) {
        t.respawnTimer = 7 + Math.random() * 5;
      } else {
        t.respawnTimer = 1.4 + Math.random() * 1.6;
      }
      storedCount[pid] += 1;
      storedValue[pid] += t.golden ? GOLDEN_VALUE : 1;
      totalCut[pid] += 1;
      arena.spawnBurst(
        new THREE.Vector3(t.x, 0.55, t.z),
        t.golden ? '#FFC21F' : '#54D96F',
        t.golden ? 14 : 7,
      );
      if (t.golden) {
        setStatus(`${winner.participant.name} 割到金色草！+3 待卸貨`, 1.6);
        arena.emitEffect('star-gain', new THREE.Vector3(t.x, 0.9, t.z), winner.participant.colorHex);
        if (winner.participant.controlType === 'human') audioManager.play('star');
      } else if (winner.participant.controlType === 'human') {
        audioManager.play('step');
      }
      if (storedCount[pid] >= STORAGE_CAPACITY) {
        setStatus(
          `${winner.participant.name} 儲存滿了！${isTeam ? '回自隊房子卸草' : '回家卸草'}`,
          1.8,
        );
        if (winner.participant.controlType === 'human') audioManager.play('item');
      }
    }

    // ----- Depositing -----
    for (const actor of actors) {
      const pid = actor.participant.playerId;
      if (storedCount[pid] <= 0) continue;
      for (const house of houses) {
        const d = Math.hypot(actor.group.position.x - house.padX, actor.group.position.z - house.padZ);
        if (d > DEPOSIT_RADIUS) continue;
        const value = storedValue[pid];
        const isOwn = house.ownerId === pid;
        // Team mode: own + teammate houses score for the depositor's
        // team (personal score on the depositor); an enemy house scores
        // for that house's owner, so the enemy team total still adds up.
        const isTeamHouse =
          isTeam && house.teamIndex !== undefined &&
          house.teamIndex === actor.participant.teamIndex;
        const scorerId = isTeamHouse ? pid : house.ownerId;
        scores[scorerId] = (scores[scorerId] ?? 0) + value;
        storedCount[pid] = 0;
        storedValue[pid] = 0;
        const aiState = aiStates.get(pid);
        if (aiState) {
          aiState.decidedTrip = false;
          aiState.wrongTrip = false;
          aiState.depositThreshold = rollThreshold(actor.participant.aiDifficulty);
        }
        arena.spawnBurst(
          new THREE.Vector3(house.padX, 0.8, house.padZ),
          house.colorHex,
          16,
        );
        const goodDeposit = isOwn || isTeamHouse;
        arena.emitEffect(
          goodDeposit ? 'mg-score' : 'coin-loss',
          new THREE.Vector3(house.padX, 1.0, house.padZ),
          house.colorHex,
        );
        if (isOwn) {
          setStatus(`🏠 ${actor.participant.name} 卸草 +${value} 分！`, 1.8);
          if (actor.participant.controlType === 'human') audioManager.play('score');
        } else if (isTeamHouse) {
          setStatus(
            `🏠 ${actor.participant.name} 卸進隊友 ${house.ownerName} 家，${teamLabel(actor.participant, teamMode!)} +${value} 分！`,
            1.8,
          );
          if (actor.participant.controlType === 'human') audioManager.play('score');
        } else if (isTeam) {
          const enemy = participants.find((p) => p.playerId === house.ownerId);
          const enemyLabel = enemy && teamMode ? teamLabel(enemy, teamMode) : '敵隊';
          setStatus(
            `😱 ${actor.participant.name} 跑錯隊！送給${enemyLabel} ${house.ownerName} +${value} 分`,
            2.2,
          );
          if (actor.participant.controlType === 'human') audioManager.play('coin-loss');
          else if (enemy?.controlType === 'human') audioManager.play('score');
        } else {
          setStatus(`😱 ${actor.participant.name} 跑錯家！${house.ownerName} +${value} 分`, 2.2);
          if (actor.participant.controlType === 'human') audioManager.play('coin-loss');
          else if (house.ownerId && participants.find((p) => p.playerId === house.ownerId)?.controlType === 'human') {
            audioManager.play('score');
          }
        }
        break;
      }
    }

    if (elapsed - lastHudEmit > 0.1 || timeLeft <= 0) {
      lastHudEmit = elapsed;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        statusTag: hudStatusTag,
        objectiveLabel: storageObjective(),
      });
    }

    if (timeLeft <= 0) finishMatch();
  });

  return {
    startPlay: () => {
      if (running || finished) return;
      running = true;
      // Discard anything pressed during the countdown: no early starts.
      for (const [pid, inp] of humanInputs) lastActionCounts.set(pid, inp.actionTriggerCount);
      actors.forEach((a) => {
        a.vx = 0;
        a.vz = 0;
      });
      callbacks.onHudUpdate({
        timeRemainingSec: MATCH_DURATION,
        scores: { ...scores },
        statusTag: isTeam
          ? '2v2 割草！卸進自隊顏色的房子，別跑錯隊！'
          : '割草裝滿回家卸貨，別跑錯家！',
        objectiveLabel: storageObjective(),
      });
    },
    resumeAfterHandoff: () => {},
    setHumanInput: (playerId: string, input: MinigameControlInput) => {
      humanInputs.set(playerId, input);
    },
    dispose: () => {
      finished = true;
      arena.dispose();
    },
  };
}
