import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AnimationManager } from '../animation/AnimationManager';
import { audioManager } from '../audio/AudioManager';
import { createBoardEnvironment } from '../board/environment/BoardEnvironmentFactory';
import type { BoardEnvironmentHandles } from '../board/environment/types';
import type { BoardDefinition, BoardTileDefinition } from '../board/types';
import { CameraTransitionManager, type CeremonyCameraStage } from '../camera/CameraTransitionManager';
import { CharacterAnimator } from '../character/animation/CharacterAnimator';
import { createCharacterModel } from '../character/model/CharacterModel';
import type { CharacterModelInstance } from '../character/model/types';
import type { CharacterAnimationId, GameSettings } from '../core/types';
import { performanceManager } from '../performance/PerformanceManager';
import type { PlayerConfig } from '../players/types';
import type { EffectId } from '../visual/EffectRegistry';
import { ParticleManager } from '../visual/ParticleManager';
import {
  createCeremonyCrown,
  createDuelArenaStage,
  createItemUsageRitual,
  type ActiveVisualRitual,
  type DuelStageRig,
} from './BoardVisualRituals';
import { Dice3D } from './Dice3D';
import { MapMonsterRig } from './MapMonsterRig';
import {
  createTileEffectRitual,
  createWarpCarryRitual,
  resolveTileEffectKind,
  resolveWarpCarryKind,
  type TileActorPose,
  type TileEffectContext,
  type TileEffectKind,
} from './TileEffectAnimations';

export type BoardCameraMode =
  | 'overview'
  | 'turn-focus'
  | 'follow-player'
  | 'dice-closeup'
  | 'event-focus'
  | 'branch-preview'
  | 'turn-order-lineup'
  | 'duel-focus'
  | 'podium-wide'
  | 'podium-mid'
  | 'podium-champion';

interface BoardActor {
  playerId: string;
  colorHex: string;
  model: CharacterModelInstance;
  animator: CharacterAnimator;
  ringMesh: THREE.Mesh;
  currentTileId: string;
  targetWorldPos: THREE.Vector3;
  prevWorldPos: THREE.Vector3;
  velocity: THREE.Vector3;
  smoothedSpeed: number;
  desiredHeadingYaw: number;
  scaleMul: number;
  ritualYOffset: number;
  ritualSpinYaw: number;
  ritualSquashY: number;
  ritualSquashXZ: number;
  ritualWorldPos: THREE.Vector3 | null;
  isHopping: boolean;
  hopStartMs: number;
  hopStartPos: THREE.Vector3;
  hopEndPos: THREE.Vector3;
  onHopFinished?: () => void;
}

function resolveCameraObstacles(
  camPos: THREE.Vector3,
  targetPos: THREE.Vector3,
  env: BoardEnvironmentHandles,
): void {
  // 1. Keep camera well above terrain/plateau/water surface
  const groundAtCam = env.getGroundY(camPos.x, camPos.z);
  const minFloorY = groundAtCam + 1.85;
  if (camPos.y < minFloorY) {
    camPos.y = minFloorY;
  }

  // 2. Push/lift outside solid island buildings, hills, gears, palaces, and trees
  const obstacles = env.getCameraObstacles();
  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    const dx = camPos.x - obs.x;
    const dz = camPos.z - obs.z;
    const distSq = dx * dx + dz * dz;
    const safeR = obs.radius + 0.85;
    if (distSq < safeR * safeR && camPos.y < obs.topY + 0.85) {
      const dist = Math.sqrt(distSq);
      const radialPush = safeR - dist;
      const verticalLift = obs.topY + 0.9 - camPos.y;
      if (verticalLift < radialPush * 1.15) {
        camPos.y = obs.topY + 0.9;
      } else if (dist > 0.001) {
        const inv = safeR / dist;
        camPos.x = obs.x + dx * inv;
        camPos.z = obs.z + dz * inv;
      } else {
        camPos.z = obs.z + safeR;
      }
    }
  }

  // 3. Sightline guard against primary tall landmark
  const primary = obstacles[0];
  if (primary) {
    const midX = (camPos.x + targetPos.x) * 0.5;
    const midY = (camPos.y + targetPos.y) * 0.5;
    const midZ = (camPos.z + targetPos.z) * 0.5;
    const cdx = midX - primary.x;
    const cdz = midZ - primary.z;
    if (cdx * cdx + cdz * cdz < 2.2 * 2.2 && midY < primary.topY - 0.8) {
      camPos.y += primary.topY - 0.6 - midY;
    }
  }
}

/**
 * Duel dais lift above the lineup anchor (whose Y is the island ground top
 * on every map). The deck in createDuelArenaStage is 0.18 thick with its
 * top exactly at the anchor, so at lift 0 the floor is coplanar with the
 * ground (sunny/cloud) or only 0.01 above it (factory/pearl) and clips /
 * z-fights with the terrain. Lifting the whole duel assembly by 0.14 puts
 * the deck top 0.14 above the ground while its underside stays 0.04 below
 * the ground top, so it reads as a seated platform with no floating gap.
 * Actors, dice and the duel camera all derive from the same lifted anchor,
 * so shoe soles (character root Y) stay flush on the deck top and the dice
 * keep their usual hover height above the actors.
 */
const DUEL_STAGE_LIFT = 0.14;

const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _actorPos = new THREE.Vector3();

function getTileSlotOffset(slotInTile: number, totalOnTile: number): [number, number] {
  if (totalOnTile <= 1) return [0, 0];
  const radius = totalOnTile === 2 ? 0.36 : 0.42;
  const angle = (slotInTile / totalOnTile) * Math.PI * 2 + Math.PI / 4;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius];
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

interface PodiumColumnEntry {
  playerId: string;
  slotX: number;
  slotZ: number;
  cylinderMesh: THREE.Mesh;
  rimMesh: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  currentHeight: number;
  targetHeight: number;
  targetBodyColor: THREE.Color;
  targetRimColor: THREE.Color;
}

export class BoardGameScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private island: BoardEnvironmentHandles;
  private monsterRig: MapMonsterRig;
  private dice: Dice3D;
  private turnOrderDiceMap = new Map<string, Dice3D>();
  private turnOrderLineupActive = false;
  private turnOrderAnchor = new THREE.Vector3(0, 0.68, 5.8);

  // Active transient 3D visual rituals (items, teleport portals)
  private activeRituals: ActiveVisualRitual[] = [];

  // Dedicated per-tile landing performance + warp carry (TileEffectAnimations).
  // At most one of each; both are safety-timed so flow can never stall on them.
  private activeTileEffect: {
    playerId: string;
    kind: TileEffectKind;
    poseDetached: boolean;
    finish: (fireCallbacks: boolean) => void;
  } | null = null;
  private activeWarpCarry: { finish: (fireCallbacks: boolean) => void } | null = null;
  private lastTileEffectKey = '';
  private lastTileEffectAtMs = 0;
  // Outcome signals App already emits around a landing (coin gain/loss, item
  // received, celebrate/fall hint), used to pick e.g. hammer vs clover shield.
  private landingSignals: {
    playerId: string;
    coinDeltaSign: -1 | 0 | 1;
    receivedItem: boolean;
    hint: 'celebrate' | 'fall' | 'idle' | null;
    atMs: number;
  } | null = null;

  // Battle Duel 3D Stage & Twin Dice
  private duelActive = false;
  private duelAnchor = new THREE.Vector3(0, 0.68, 5.8);
  private duelStage: DuelStageRig | null = null;
  private duelChallengerId: string | null = null;
  private duelOpponentId: string | null = null;
  private duelChallengerDie: Dice3D | null = null;
  private duelOpponentDie: Dice3D | null = null;
  private duelStaggerTimer = 0;

  // Dynamic Ground-Up Elevation Award Podium
  private podiumActive = false;
  private podiumRoot: THREE.Group | null = null;
  private podiumGeometries: THREE.BufferGeometry[] = [];
  private podiumMaterials: THREE.Material[] = [];
  private podiumColumns = new Map<string, PodiumColumnEntry>();
  private podiumCrown: { group: THREE.Group; dispose: () => void } | null = null;
  private podiumCrownVisible = false;
  private podiumCrownTarget = new THREE.Vector3();
  private podiumAnchor = new THREE.Vector3(0, 0.68, 5.8);
  private podiumChampionOffset = new THREE.Vector3(0, 1.38, 0);
  private lastCeremonyFireworkMs = 0;

  private maxAniso = 2;
  private board: BoardDefinition;
  private actors = new Map<string, BoardActor>();
  private ringGeo: THREE.RingGeometry;
  private ringMaterials: THREE.Material[] = [];
  private bananaTrapGroup: THREE.Group | null = null;
  private bananaTrapGeometries: THREE.BufferGeometry[] = [];
  private bananaTrapMaterials: THREE.Material[] = [];
  private bananaTrapKey = '';
  private hemiLight: THREE.HemisphereLight | null = null;
  private sunLight: THREE.DirectionalLight | null = null;
  private rimLight: THREE.DirectionalLight | null = null;
  private particles: ParticleManager;
  private cameraTransition = new CameraTransitionManager();

  private isSoftwareGl: boolean;
  private settings: GameSettings;
  private frameId = 0;
  private lastTimeMs = 0;
  private startTimeMs = 0;
  private disposed = false;

  private cameraMode: BoardCameraMode = 'follow-player';
  private focusedPlayerId: string | null = null;
  private chaseYaw = 0;
  private chaseYawInitialized = false;
  private turnSwitchArcUntilMs = 0;
  private branchFocusTarget = new THREE.Vector3(0, 0.8, 0);
  private branchFocusCamPos = new THREE.Vector3(0, 16.5, 20.5);
  private desiredTarget = new THREE.Vector3(0, 0.7, 0.2);
  private desiredCamPos = new THREE.Vector3(0, 16.5, 20.5);

  private resizeObserver: ResizeObserver | null = null;
  /** Online parity: host mirrors every public effect call to guests. */
  fxSink: ((name: string, args: unknown[]) => void) | null = null;
  private fx(name: string, ...args: unknown[]): void { try { this.fxSink?.(name, args); } catch {} }

  constructor(options: {
    container: HTMLElement;
    board: BoardDefinition;
    players: PlayerConfig[];
    initialTilePositions: Record<string, string>;
    initialSettings: GameSettings;
  }) {
    this.container = options.container;
    this.board = options.board;
    this.settings = { ...options.initialSettings };
    this.isSoftwareGl = performanceManager.detectSoftwareWebGL();
    this.cameraTransition.setShakeLevel(this.settings.cameraShake);

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const budget = performanceManager.getQualityBudget(
      this.settings.graphicsQuality,
      this.settings.effectsQuality,
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: budget.antialias,
      powerPreference: 'high-performance',
    });
    performanceManager.configureRenderer(
      this.renderer,
      this.settings.graphicsQuality,
      width,
      height,
    );

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#6BBFFF');
    this.scene.fog = new THREE.FogExp2('#96D6FF', 0.0085);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = envTarget.texture;
    // RoomEnvironment at full strength washes out the candy colors;
    // keep it as a soft fill so the sun/hemi lights shape the scene.
    this.scene.environmentIntensity = 0.55;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const initialAspect = width / height;
    const initialFov = initialAspect < 1 ? Math.min(68, 44 / Math.max(0.65, initialAspect)) : 44;
    this.camera = new THREE.PerspectiveCamera(initialFov, initialAspect, 0.1, 160);
    this.camera.position.copy(this.desiredCamPos);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.copy(this.desiredTarget);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    // Lock camera to default choreography (no user free-orbit selection or drag)
    this.controls.enableRotate = false;
    this.controls.enablePan = false;
    this.controls.enableZoom = false;

    this.setupLighting();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.maxAniso = maxAniso;
    this.island = createBoardEnvironment(this.board, maxAniso);
    const overview = this.island.getOverviewCamera();
    this.desiredTarget.copy(overview.target);
    this.desiredCamPos.copy(overview.position);
    this.camera.position.copy(this.desiredCamPos);
    this.controls.target.copy(this.desiredTarget);
    this.scene.add(this.island.group);
    this.monsterRig = new MapMonsterRig(this.board);
    this.scene.add(this.monsterRig.group);

    this.dice = new Dice3D(maxAniso);
    this.scene.add(this.dice.root);
    this.particles = new ParticleManager(
      this.scene,
      this.settings.graphicsQuality,
      this.settings.effectsQuality,
    );

    this.ringGeo = new THREE.RingGeometry(0.32, 0.44, 24);
    this.ringGeo.rotateX(-Math.PI / 2);

    this.initPlayers(options.players, options.initialTilePositions);
    this.syncTileOccupancyPositions(true);
    this.cameraTransition.snap(this.camera.position, this.controls.target);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('resize', this.handleResize);

    this.startLoop();
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight('#A8DCFF', '#FFE1BD', 0.9);
    hemi.position.set(0, 25, 0);
    this.hemiLight = hemi;
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#FFF5DF', 1.52);
    sun.position.set(14, 22, 16);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 55;
    sun.shadow.camera.left = -16;
    sun.shadow.camera.right = 16;
    sun.shadow.camera.top = 16;
    sun.shadow.camera.bottom = -16;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    this.sunLight = sun;
    performanceManager.updateShadowLight(sun, this.settings.graphicsQuality);
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight('#FFE599', 0.56);
    rim.position.set(-14, 10, -14);
    this.rimLight = rim;
    this.scene.add(rim);
  }

  setRoundTheme(round: number, totalRounds: number): void {
    this.monsterRig.setRound(round);
    this.island.setRoundTheme(round, totalRounds);
    const sky = this.island.getSkyLightingState(round, totalRounds);
    this.scene.background = new THREE.Color(sky.backgroundHex);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(sky.fogHex);
      this.scene.fog.density = sky.fogDensity;
    }
    if (this.sunLight) {
      this.sunLight.color.set(sky.sunHex);
      this.sunLight.intensity = sky.sunIntensity ?? 1.52;
    }
    if (this.hemiLight) {
      this.hemiLight.color.set(sky.hemiHex);
      this.hemiLight.intensity = sky.hemiIntensity ?? 0.9;
    }
    if (this.rimLight) {
      this.rimLight.color.set(sky.rimHex);
      this.rimLight.intensity = sky.rimIntensity ?? 0.56;
    }
  }

  refreshBoardTiles(
    tiles: BoardTileDefinition[],
    blockedTileIds: string[],
    boostedTileIds: string[] = [],
  ): void {
    this.board = { ...this.board, tiles };
    this.island.refreshTileVisuals(tiles, blockedTileIds, boostedTileIds);
  }

  setDynamicMechanicState(blockedTileIds: string[], round: number): void {
    this.island.setDynamicMechanicState?.(blockedTileIds, round);
  }

  /** 香蕉皮陷阱標記：每格一個黃色果皮，同步自 MatchState.bananaTraps。 */
  setBananaTraps(traps: { tileId: string; ownerId: string }[]): void {
    const key = traps.map((t) => `${t.tileId}:${t.ownerId}`).sort().join('|');
    if (key === this.bananaTrapKey) return;
    this.bananaTrapKey = key;
    this.clearBananaTrapMeshes();
    if (traps.length === 0) return;
    const group = new THREE.Group();
    const peelMat = new THREE.MeshStandardMaterial({
      color: '#FFD21F',
      emissive: '#F59F00',
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.15,
    });
    const stemMat = new THREE.MeshStandardMaterial({ color: '#65A30D', roughness: 0.5 });
    this.bananaTrapMaterials.push(peelMat, stemMat);
    const stripGeo = new THREE.ConeGeometry(0.1, 0.5, 8);
    stripGeo.scale(1, 1, 0.45);
    const stemGeo = new THREE.CylinderGeometry(0.032, 0.045, 0.2, 8);
    this.bananaTrapGeometries.push(stripGeo, stemGeo);
    for (const trap of traps) {
      const tile = this.board.tiles.find((t) => t.id === trap.tileId);
      if (!tile) continue;
      const peel = new THREE.Group();
      peel.position.set(tile.position[0] + 0.34, tile.position[1] + 0.2, tile.position[2] + 0.34);
      for (let i = 0; i < 4; i++) {
        const strip = new THREE.Mesh(stripGeo, peelMat);
        const ang = (i / 4) * Math.PI * 2 + 0.4;
        strip.position.set(Math.cos(ang) * 0.18, 0.08, Math.sin(ang) * 0.18);
        strip.rotation.set(Math.sin(ang) * 1.15, 0, -Math.cos(ang) * 1.15);
        peel.add(strip);
      }
      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.y = 0.18;
      peel.add(stem);
      group.add(peel);
    }
    this.bananaTrapGroup = group;
    this.scene.add(group);
  }

  private clearBananaTrapMeshes(): void {
    if (this.bananaTrapGroup) {
      this.scene.remove(this.bananaTrapGroup);
      this.bananaTrapGroup = null;
    }
    this.bananaTrapGeometries.forEach((g) => g.dispose());
    this.bananaTrapMaterials.forEach((m) => m.dispose());
    this.bananaTrapGeometries = [];
    this.bananaTrapMaterials = [];
  }

  private initPlayers(players: PlayerConfig[], initialTilePositions: Record<string, string>): void {
    players.forEach((p) => {
      const model = createCharacterModel();
      model.joints.root.scale.setScalar(0.62);
      model.applyCosmetics(p.cosmeticIds, p.colorHex);

      const ringMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(p.colorHex),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
      });
      this.ringMaterials.push(ringMat);
      const ringMesh = new THREE.Mesh(this.ringGeo, ringMat);
      ringMesh.position.y = 0.02;
      model.joints.root.add(ringMesh);

      this.scene.add(model.joints.root);

      const tileId = initialTilePositions[p.id] ?? this.board.startTileId;
      const initialYaw = this.getOutgoingHeadingYaw(tileId);
      const actor: BoardActor = {
        playerId: p.id,
        colorHex: p.colorHex,
        model,
        animator: new CharacterAnimator(model.joints),
        ringMesh,
        currentTileId: tileId,
        targetWorldPos: new THREE.Vector3(),
        prevWorldPos: new THREE.Vector3(),
        velocity: new THREE.Vector3(),
        smoothedSpeed: 0,
        desiredHeadingYaw: initialYaw,
        scaleMul: 1,
        ritualYOffset: 0,
        ritualSpinYaw: 0,
        ritualSquashY: 1,
        ritualSquashXZ: 1,
        ritualWorldPos: null,
        isHopping: false,
        hopStartMs: 0,
        hopStartPos: new THREE.Vector3(),
        hopEndPos: new THREE.Vector3(),
      };
      this.actors.set(p.id, actor);
    });
  }

  private getOutgoingHeadingYaw(tileId: string): number {
    const tile = this.board.tiles.find((t) => t.id === tileId);
    if (!tile || tile.nextTileIds.length === 0) return 0;
    const next = this.board.tiles.find((t) => t.id === tile.nextTileIds[0]);
    if (!next) return 0;
    const dx = next.position[0] - tile.position[0];
    const dz = next.position[2] - tile.position[2];
    return dx * dx + dz * dz > 0.001 ? Math.atan2(dx, dz) : 0;
  }

  private getTilePositionVec(tileId: string): THREE.Vector3 {
    const tile = this.board.tiles.find((t) => t.id === tileId) ?? this.board.tiles[0];
    return new THREE.Vector3(tile.position[0], tile.position[1] + 0.168, tile.position[2]);
  }

  private syncTileOccupancyPositions(immediate = false): void {
    if (this.turnOrderLineupActive || this.podiumActive || this.duelActive) return;
    const byTile = new Map<string, BoardActor[]>();
    for (const actor of this.actors.values()) {
      const list = byTile.get(actor.currentTileId) ?? [];
      list.push(actor);
      byTile.set(actor.currentTileId, list);
    }

    for (const [tileId, list] of byTile.entries()) {
      const center = this.getTilePositionVec(tileId);
      list.forEach((actor, idx) => {
        const [ox, oz] = getTileSlotOffset(idx, list.length);
        actor.targetWorldPos.set(center.x + ox, center.y, center.z + oz);
        if (immediate && !actor.isHopping) {
          actor.model.joints.root.position.copy(actor.targetWorldPos);
          actor.prevWorldPos.copy(actor.targetWorldPos);
          actor.desiredHeadingYaw = this.getOutgoingHeadingYaw(tileId);
        }
      });
    }
  }

  stepPlayerToTile(playerId: string, nextTileId: string, onDone: () => void): void {
    this.fx('stepPlayerToTile', playerId, nextTileId);
    const actor = this.actors.get(playerId);
    if (!actor) {
      onDone();
      return;
    }

    // Hopping onward (pass-through / extra steps) releases tile-effect pose
    // control; its props finish at the tile they belong to.
    this.detachTileEffectPose(playerId);
    actor.currentTileId = nextTileId;
    this.syncTileOccupancyPositions(false);

    actor.hopStartPos.copy(actor.model.joints.root.position);
    actor.hopEndPos.copy(actor.targetWorldPos);
    actor.hopStartMs = performance.now();
    actor.isHopping = true;
    actor.onHopFinished = onDone;

    const dx = actor.hopEndPos.x - actor.hopStartPos.x;
    const dz = actor.hopEndPos.z - actor.hopStartPos.z;
    if (dx * dx + dz * dz > 0.001) {
      actor.desiredHeadingYaw = Math.atan2(dx, dz);
    }

    actor.animator.setAnimation('jump');
  }

  teleportPlayerToTile(playerId: string, tileId: string): void {
    this.fx('teleportPlayerToTile', playerId, tileId);
    const actor = this.actors.get(playerId);
    if (!actor) return;
    const oldPos = actor.model.joints.root.position.clone();
    this.particles.emit('teleport', { x: oldPos.x, y: oldPos.y + 0.85, z: oldPos.z });
    actor.isHopping = false;
    actor.currentTileId = tileId;
    this.syncTileOccupancyPositions(true);
    const newPos = actor.model.joints.root.position;
    this.particles.emit('teleport', { x: newPos.x, y: newPos.y + 0.85, z: newPos.z });
    AnimationManager.triggerContextAnimation(actor.animator, 'teleport', { oneShot: true });
    this.cameraTransition.triggerShake(0.26, 0.25);
  }

  playItemUsageRitual(playerId: string, itemId: string, onComplete?: () => void): void {
    this.fx('playItemUsageRitual', playerId, itemId);
    const actor = this.actors.get(playerId);
    if (!actor) {
      onComplete?.();
      return;
    }
    const anchor = actor.model.joints.root.position;
    AnimationManager.triggerContextAnimation(actor.animator, 'use-item', {
      oneShot: true,
      durationSec: 1.1,
      returnTo: 'idle',
    });
    this.particles.emit('item-use', { x: anchor.x, y: anchor.y + 0.95, z: anchor.z });
    const ritual = createItemUsageRitual(itemId, anchor, performance.now(), onComplete);
    this.scene.add(ritual.root);
    this.activeRituals.push(ritual);
  }

  /* ---------------------------------------------------------------- */
  /* Dedicated tile-effect performances (TileEffectAnimations)         */
  /* ---------------------------------------------------------------- */

  private resetActorPose(actor: BoardActor): void {
    actor.scaleMul = 1;
    actor.ritualYOffset = 0;
    actor.ritualSpinYaw = 0;
    actor.ritualSquashY = 1;
    actor.ritualSquashXZ = 1;
    actor.ritualWorldPos = null;
  }

  private applyActorPose(actor: BoardActor, pose: TileActorPose): void {
    if (pose.scaleMul !== undefined) actor.scaleMul = pose.scaleMul;
    if (pose.squashY !== undefined) actor.ritualSquashY = pose.squashY;
    if (pose.squashXZ !== undefined) actor.ritualSquashXZ = pose.squashXZ;
    if (pose.yOffset !== undefined) actor.ritualYOffset = pose.yOffset;
    if (pose.spinYaw !== undefined) actor.ritualSpinYaw = pose.spinYaw;
    if (pose.worldPos !== undefined) {
      actor.ritualWorldPos = pose.worldPos ? pose.worldPos.clone() : null;
    }
  }

  private makeTileEffectContext(
    actor: BoardActor,
    anchor: THREE.Vector3,
    headingYaw: number,
    signals: { coinDeltaSign: -1 | 0 | 1; receivedItem: boolean; hint: 'celebrate' | 'fall' | 'idle' | null },
    poseGate: () => boolean,
  ): TileEffectContext {
    return {
      anchor,
      headingYaw,
      playerColorHex: actor.colorHex,
      coinDeltaSign: signals.coinDeltaSign,
      receivedItem: signals.receivedItem,
      hint: signals.hint,
      pose: (pose) => {
        if (poseGate()) this.applyActorPose(actor, pose);
      },
      anim: (id, durSec) => {
        AnimationManager.triggerContextAnimation(actor.animator, id, {
          oneShot: true,
          durationSec: durSec,
          returnTo: 'idle',
        });
      },
      emit: (effect, pos, colorHex) => {
        this.particles.emit(effect, pos, colorHex ? { overrideColor: colorHex } : undefined);
      },
      sfx: (id) => audioManager.play(id),
      shake: (magnitude, durSec) => this.cameraTransition.triggerShake(magnitude, durSec),
      haptic: (level) => audioManager.haptic(level),
    };
  }

  /**
   * Run a ritual with a hard safety timeout: if the render loop stalls
   * (hidden tab, GPU hitch) the ritual is force-finished and its callbacks
   * still fire exactly once, so game flow never waits on an animation.
   */
  private startManagedRitual(
    ritual: ActiveVisualRitual,
    onDone: () => void,
  ): (fireCallbacks: boolean) => void {
    let finished = false;
    const finish = (fireCallbacks: boolean) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(safetyTimer);
      const idx = this.activeRituals.indexOf(ritual);
      if (idx >= 0) this.activeRituals.splice(idx, 1);
      try {
        ritual.dispose();
      } catch {
        // Disposal must never break flow.
      }
      if (fireCallbacks) onDone();
    };
    const safetyTimer = window.setTimeout(() => finish(true), ritual.durationMs + 600);
    const loopComplete = ritual.onComplete;
    ritual.onComplete = () => {
      loopComplete?.();
      finish(true);
    };
    this.scene.add(ritual.root);
    this.activeRituals.push(ritual);
    return finish;
  }

  /**
   * Play the dedicated landing performance for a tile. Called automatically
   * from triggerTilePulse on landings; also public so flow code can trigger
   * a specific kind (e.g. 'star-purchase') explicitly. Returns false when
   * the actor/tile is unknown — callers never need to wait on it.
   */
  playTileEffectAnimation(
    playerId: string,
    tileId: string,
    options?: {
      kind?: TileEffectKind;
      coinDeltaSign?: -1 | 0 | 1;
      receivedItem?: boolean;
      hint?: 'celebrate' | 'fall' | 'idle' | null;
      onComplete?: () => void;
    },
  ): boolean {
    const actor = this.actors.get(playerId);
    const tile = this.board.tiles.find((t) => t.id === tileId);
    if (!actor || !tile || this.disposed) {
      options?.onComplete?.();
      return false;
    }
    // One tile performance at a time; a new landing supersedes the old one
    // (its completion callback still fires so nothing can stall on it).
    this.activeTileEffect?.finish(true);
    this.activeTileEffect = null;
    this.resetActorPose(actor);

    const kind = options?.kind ?? resolveTileEffectKind(tile);
    const entry: NonNullable<BoardGameScene['activeTileEffect']> = {
      playerId,
      kind,
      poseDetached: false,
      finish: () => {},
    };
    try {
      const ctx = this.makeTileEffectContext(
        actor,
        actor.model.joints.root.position.clone(),
        actor.desiredHeadingYaw,
        {
          coinDeltaSign: options?.coinDeltaSign ?? 0,
          receivedItem: options?.receivedItem ?? false,
          hint: options?.hint ?? null,
        },
        () => !entry.poseDetached && this.activeTileEffect === entry,
      );
      const ritual = createTileEffectRitual(kind, ctx, performance.now());
      entry.finish = this.startManagedRitual(ritual, () => {
        if (this.activeTileEffect === entry) this.activeTileEffect = null;
        if (!entry.poseDetached) this.resetActorPose(actor);
        options?.onComplete?.();
      });
      this.activeTileEffect = entry;
      this.lastTileEffectKey = `${playerId}:${tileId}:${kind}`;
      this.lastTileEffectAtMs = performance.now();
      return true;
    } catch {
      this.resetActorPose(actor);
      options?.onComplete?.();
      return false;
    }
  }

  /** Release pose control (actor is about to hop / duel / podium) while
   *  letting the props finish and dispose on schedule. */
  private detachTileEffectPose(playerId?: string): void {
    const entry = this.activeTileEffect;
    if (!entry || entry.poseDetached) return;
    if (playerId && entry.playerId !== playerId) return;
    entry.poseDetached = true;
    const actor = this.actors.get(entry.playerId);
    if (actor) this.resetActorPose(actor);
  }

  private recordLandingSignal(
    playerId: string,
    patch: Partial<{ coinDeltaSign: -1 | 0 | 1; receivedItem: boolean; hint: 'celebrate' | 'fall' | 'idle' | null }>,
  ): void {
    const now = performance.now();
    const prev = this.landingSignals;
    if (!prev || prev.playerId !== playerId || now - prev.atMs > 600) {
      this.landingSignals = {
        playerId,
        coinDeltaSign: 0,
        receivedItem: false,
        hint: null,
        atMs: now,
      };
    }
    Object.assign(this.landingSignals!, patch, { atMs: now });
  }

  /**
   * Warp performance: the actor is physically grabbed and flown to the
   * destination — crane claw for warp tiles, tornado for random-warp,
   * giant bubble for sea portals (also used by the warp-feather item).
   * onMidpoint fires mid-flight (actor relocated), onComplete on set-down;
   * both are guaranteed by the managed-ritual safety timeout.
   */
  playTeleportRitual(
    playerId: string,
    destTileId: string,
    onMidpoint?: () => void,
    onComplete?: () => void,
  ): void {
    this.fx('playTeleportRitual', playerId, destTileId);
    const actor = this.actors.get(playerId);
    if (!actor) {
      onMidpoint?.();
      onComplete?.();
      return;
    }
    // The carry supersedes any landing performance on the source tile.
    this.activeTileEffect?.finish(true);
    this.activeTileEffect = null;
    this.activeWarpCarry?.finish(true);
    this.activeWarpCarry = null;
    this.resetActorPose(actor);

    const srcTile = this.board.tiles.find((t) => t.id === actor.currentTileId);
    const kind = resolveWarpCarryKind(srcTile);
    const srcPos = actor.model.joints.root.position.clone();
    const destPos = this.getTilePositionVec(destTileId);
    this.setCameraMode('event-focus', playerId);
    const dx = destPos.x - srcPos.x;
    const dz = destPos.z - srcPos.z;
    if (dx * dx + dz * dz > 0.001) {
      actor.desiredHeadingYaw = Math.atan2(dx, dz);
    }
    actor.isHopping = false;
    this.particles.emit('teleport', { x: srcPos.x, y: srcPos.y + 0.9, z: srcPos.z });
    this.cameraTransition.triggerShake(0.2, 0.2);

    let midpointFired = false;
    const fireMidpoint = () => {
      if (midpointFired) return;
      midpointFired = true;
      // Factory claw-swap: the rival on the destination tile is moved back
      // to the monster danger tile the actor was grabbed from.
      const originTileId = actor.currentTileId;
      if (originTileId !== destTileId && this.monsterRig.isDangerTile(originTileId)) {
        for (const other of this.actors.values()) {
          if (other !== actor && other.currentTileId === destTileId) {
            other.isHopping = false;
            other.currentTileId = originTileId;
          }
        }
      }
      actor.currentTileId = destTileId;
      this.syncTileOccupancyPositions(false);
      this.island.triggerTilePulse(destTileId, '#00B8D9');
      onMidpoint?.();
    };

    try {
      const ctx = this.makeTileEffectContext(
        actor,
        srcPos,
        actor.desiredHeadingYaw,
        { coinDeltaSign: 0, receivedItem: false, hint: null },
        () => true,
      );
      const ritual = createWarpCarryRitual(
        kind,
        srcPos,
        destPos,
        ctx,
        performance.now(),
        fireMidpoint,
        () => {},
      );
      const finish = this.startManagedRitual(ritual, () => {
        fireMidpoint();
        this.activeWarpCarry = null;
        this.resetActorPose(actor);
        actor.currentTileId = destTileId;
        this.syncTileOccupancyPositions(true);
        actor.desiredHeadingYaw = this.getOutgoingHeadingYaw(destTileId);
        AnimationManager.triggerContextAnimation(actor.animator, 'land', {
          oneShot: true,
          durationSec: 0.35,
          returnTo: 'idle',
        });
        onComplete?.();
      });
      this.activeWarpCarry = { finish };
    } catch {
      this.resetActorPose(actor);
      fireMidpoint();
      this.syncTileOccupancyPositions(true);
      onComplete?.();
    }
  }

  /**
   * Position-swap item: both actors are claw-carried past each other to
   * each other's tile at the same time. State already holds the swapped
   * tiles; actor tile ids flip at the shared midpoint. Completion is
   * guaranteed by the managed-ritual safety timeouts.
   */
  playPositionSwapRitual(
    playerId: string,
    opponentId: string,
    onComplete?: () => void,
  ): void {
    this.fx('playPositionSwapRitual', playerId, opponentId);
    const actor = this.actors.get(playerId);
    const opponent = this.actors.get(opponentId);
    if (!actor || !opponent || actor === opponent) {
      onComplete?.();
      return;
    }
    this.activeTileEffect?.finish(true);
    this.activeTileEffect = null;
    this.activeWarpCarry?.finish(true);
    this.activeWarpCarry = null;
    this.resetActorPose(actor);
    this.resetActorPose(opponent);

    const actorTileId = actor.currentTileId;
    const opponentTileId = opponent.currentTileId;
    const actorSrc = actor.model.joints.root.position.clone();
    const opponentSrc = opponent.model.joints.root.position.clone();
    const actorDest = this.getTilePositionVec(opponentTileId);
    const opponentDest = this.getTilePositionVec(actorTileId);
    this.setCameraMode('event-focus', playerId);
    actor.isHopping = false;
    opponent.isHopping = false;
    this.particles.emit('teleport', { x: actorSrc.x, y: actorSrc.y + 0.9, z: actorSrc.z });
    this.particles.emit('teleport', {
      x: opponentSrc.x,
      y: opponentSrc.y + 0.9,
      z: opponentSrc.z,
    });
    this.cameraTransition.triggerShake(0.24, 0.22);

    let midpointFired = false;
    const fireMidpoint = () => {
      if (midpointFired) return;
      midpointFired = true;
      actor.currentTileId = opponentTileId;
      opponent.currentTileId = actorTileId;
      this.syncTileOccupancyPositions(false);
      this.island.triggerTilePulse(opponentTileId, '#EC4899');
      this.island.triggerTilePulse(actorTileId, '#EC4899');
    };

    let remaining = 2;
    const oneDone = () => {
      remaining -= 1;
      if (remaining > 0) return;
      fireMidpoint();
      this.activeWarpCarry = null;
      this.resetActorPose(actor);
      this.resetActorPose(opponent);
      actor.currentTileId = opponentTileId;
      opponent.currentTileId = actorTileId;
      this.syncTileOccupancyPositions(true);
      actor.desiredHeadingYaw = this.getOutgoingHeadingYaw(opponentTileId);
      opponent.desiredHeadingYaw = this.getOutgoingHeadingYaw(actorTileId);
      for (const a of [actor, opponent]) {
        AnimationManager.triggerContextAnimation(a.animator, 'land', {
          oneShot: true,
          durationSec: 0.35,
          returnTo: 'idle',
        });
      }
      onComplete?.();
    };

    try {
      const startedAt = performance.now();
      const mkRitual = (
        who: BoardActor,
        src: THREE.Vector3,
        dest: THREE.Vector3,
      ) => {
        const ctx = this.makeTileEffectContext(
          who,
          src,
          who.desiredHeadingYaw,
          { coinDeltaSign: 0, receivedItem: false, hint: null },
          () => true,
        );
        return createWarpCarryRitual('claw', src, dest, ctx, startedAt, fireMidpoint, () => {});
      };
      const finishA = this.startManagedRitual(mkRitual(actor, actorSrc, actorDest), oneDone);
      const finishB = this.startManagedRitual(
        mkRitual(opponent, opponentSrc, opponentDest),
        oneDone,
      );
      this.activeWarpCarry = {
        finish: (fire: boolean) => {
          finishA(fire);
          finishB(fire);
        },
      };
    } catch {
      this.resetActorPose(actor);
      this.resetActorPose(opponent);
      fireMidpoint();
      this.syncTileOccupancyPositions(true);
      onComplete?.();
    }
  }

  startBattleDuelCeremony(challengerId: string, opponentId: string | null): void {
    this.fx('startBattleDuelCeremony', challengerId, opponentId);
    this.detachTileEffectPose();
    this.endBattleDuelCeremony(false);
    this.duelActive = true;
    this.duelChallengerId = challengerId;
    this.duelOpponentId = opponentId;
    this.hideDice();

    const [ax, ay, az] = this.island.getLineupAnchor?.() ?? [0, 0.68, 5.8];
    // Lift floor + actors + dice together (see DUEL_STAGE_LIFT): deck top,
    // shoe soles and the dice anchor all sit at duelAnchor.y.
    this.duelAnchor.set(ax, ay + DUEL_STAGE_LIFT, az);
    this.duelStage = createDuelArenaStage(this.duelAnchor, opponentId === null);
    this.scene.add(this.duelStage.root);

    const challenger = this.actors.get(challengerId);
    const leftPos = new THREE.Vector3(ax - 1.18, this.duelAnchor.y, az);
    const rightPos = new THREE.Vector3(ax + 1.18, this.duelAnchor.y, az);

    if (challenger) {
      challenger.isHopping = false;
      challenger.targetWorldPos.copy(leftPos);
      challenger.model.joints.root.position.copy(leftPos);
      challenger.prevWorldPos.copy(leftPos);
      challenger.desiredHeadingYaw = Math.PI * 0.44;
      challenger.model.joints.root.rotation.y = Math.PI * 0.44;
      challenger.animator.setAnimation('idle');
    }

    if (opponentId) {
      const opp = this.actors.get(opponentId);
      if (opp) {
        opp.isHopping = false;
        opp.targetWorldPos.copy(rightPos);
        opp.model.joints.root.position.copy(rightPos);
        opp.prevWorldPos.copy(rightPos);
        opp.desiredHeadingYaw = -Math.PI * 0.44;
        opp.model.joints.root.rotation.y = -Math.PI * 0.44;
        opp.animator.setAnimation('idle');
      }
    }

    this.cameraMode = 'duel-focus';
    this.focusedPlayerId = null;
    this.updateCameraTargets(0.016);

    const cDie = new Dice3D(this.maxAniso);
    const oDie = new Dice3D(this.maxAniso);
    this.scene.add(cDie.root, oDie.root);
    cDie.showReady(leftPos, 1, this.desiredCamPos, this.camera.up);
    oDie.showReady(rightPos, 1, this.desiredCamPos, this.camera.up);
    this.duelChallengerDie = cDie;
    this.duelOpponentDie = oDie;
  }

  rollBattleDuelCeremony(
    challengerRoll: number,
    opponentRoll: number,
    winnerId: string | null,
    onDone: () => void,
  ): void {
    this.fx('rollBattleDuelCeremony', challengerRoll, opponentRoll, winnerId);
    if (!this.duelActive || !this.duelChallengerDie || !this.duelOpponentDie) {
      onDone();
      return;
    }

    const challenger = this.duelChallengerId ? this.actors.get(this.duelChallengerId) : null;
    const opponent = this.duelOpponentId ? this.actors.get(this.duelOpponentId) : null;
    if (challenger) {
      AnimationManager.triggerContextAnimation(challenger.animator, 'roll-dice', { oneShot: true });
    }
    if (opponent) {
      AnimationManager.triggerContextAnimation(opponent.animator, 'roll-dice', { oneShot: true });
    }

    this.duelChallengerDie.startSpinning();
    this.duelOpponentDie.startSpinning();

    window.clearTimeout(this.duelStaggerTimer);
    this.duelStaggerTimer = window.setTimeout(() => {
      if (this.disposed || !this.duelActive || !this.duelChallengerDie) return;
      this.duelChallengerDie.stopAndReveal([challengerRoll], this.camera.position, this.camera.up, () => {
        const cPos = this.duelChallengerDie?.root.position;
        if (cPos) this.particles.emit('dice-stop', { x: cPos.x, y: cPos.y + 0.25, z: cPos.z });
      });

      this.duelStaggerTimer = window.setTimeout(() => {
        if (this.disposed || !this.duelActive || !this.duelOpponentDie) {
          onDone();
          return;
        }
        this.duelOpponentDie.stopAndReveal([opponentRoll], this.camera.position, this.camera.up, () => {
          const oPos = this.duelOpponentDie?.root.position;
          if (oPos) this.particles.emit('dice-stop', { x: oPos.x, y: oPos.y + 0.25, z: oPos.z });
          this.cameraTransition.triggerShake(0.28, 0.26);

          const challengerWon = winnerId === this.duelChallengerId;
          if (challenger) {
            AnimationManager.triggerContextAnimation(
              challenger.animator,
              challengerWon ? 'celebrate' : 'fall',
              { oneShot: true, durationSec: 1.4, returnTo: 'idle' },
            );
          }
          if (opponent) {
            AnimationManager.triggerContextAnimation(
              opponent.animator,
              challengerWon ? 'fall' : 'celebrate',
              { oneShot: true, durationSec: 1.4, returnTo: 'idle' },
            );
          }

          this.duelStage?.triggerCoinArc(!challengerWon);
          const winX = challengerWon ? this.duelAnchor.x - 1.18 : this.duelAnchor.x + 1.18;
          this.particles.emit('coin-gain', { x: winX, y: this.duelAnchor.y + 1.1, z: this.duelAnchor.z });
          onDone();
        });
      }, 280);
    }, 380);
  }

  endBattleDuelCeremony(restoreTiles = true): void {
    this.fx('endBattleDuelCeremony', restoreTiles);
    window.clearTimeout(this.duelStaggerTimer);
    this.duelActive = false;
    this.duelChallengerId = null;
    this.duelOpponentId = null;
    if (this.duelStage) {
      this.duelStage.dispose();
      this.duelStage = null;
    }
    if (this.duelChallengerDie) {
      this.scene.remove(this.duelChallengerDie.root);
      this.duelChallengerDie.dispose();
      this.duelChallengerDie = null;
    }
    if (this.duelOpponentDie) {
      this.scene.remove(this.duelOpponentDie.root);
      this.duelOpponentDie.dispose();
      this.duelOpponentDie = null;
    }
    if (restoreTiles) {
      this.syncTileOccupancyPositions(true);
      for (const actor of this.actors.values()) {
        actor.animator.setAnimation('idle');
      }
    }
  }

  setPlayerAnimation(playerId: string, anim: CharacterAnimationId): void {
    this.fx('setPlayerAnimation', playerId, anim);
    const actor = this.actors.get(playerId);
    actor?.animator.setAnimation(anim);
  }

  playActorOneShot(playerId: string, anim: CharacterAnimationId, durationSec?: number): void {
    this.fx('playActorOneShot', playerId, anim, durationSec);
    const actor = this.actors.get(playerId);
    if (!actor) return;
    // Map monster attack: lunge at the player who fell on its danger tile.
    if (anim === 'fall') {
      this.monsterRig.lungeIfDanger(actor.currentTileId, actor.model.joints.root.position);
    }
    if (anim === 'celebrate' || anim === 'fall') {
      this.recordLandingSignal(playerId, { hint: anim });
    }
    AnimationManager.triggerContextAnimation(actor.animator, anim, {
      oneShot: true,
      durationSec,
      returnTo: 'idle',
    });
  }

  emitEffect(
    effectId: EffectId,
    playerId?: string,
    tileId?: string,
    overrideColor?: string,
  ): void {
    this.fx('emitEffect', effectId, playerId, tileId, overrideColor);
    if (playerId) {
      if (effectId === 'coin-gain') this.recordLandingSignal(playerId, { coinDeltaSign: 1 });
      else if (effectId === 'coin-loss') this.recordLandingSignal(playerId, { coinDeltaSign: -1 });
      else if (effectId === 'item-use') this.recordLandingSignal(playerId, { receivedItem: true });
    }
    let origin = { x: 0, y: 1.0, z: 0 };
    if (playerId) {
      const actor = this.actors.get(playerId);
      if (actor) {
        const pos = actor.model.joints.root.position;
        origin = { x: pos.x, y: pos.y + 0.9, z: pos.z };
      }
    } else if (tileId) {
      const pos = this.getTilePositionVec(tileId);
      origin = { x: pos.x, y: pos.y + 0.75, z: pos.z };
    }
    this.particles.emit(effectId, origin, { overrideColor });
  }

  triggerCameraShake(magnitude = 0.3, durationSec = 0.28): void {
    this.fx('triggerCameraShake', magnitude, durationSec);
    this.cameraTransition.triggerShake(magnitude, durationSec);
  }

  setActiveStarTile(tileId: string): void {
    this.fx('setActiveStarTile', tileId);
    this.island.setActiveStarTile(tileId);
  }

  setBranchIndicators(branchTileIds: string[]): void {
    this.fx('setBranchIndicators', branchTileIds);
    this.island.setBranchIndicators(branchTileIds);
  }

  setPreviewPath(pathTileIds: string[], endingTileIds: string[]): void {
    this.fx('setPreviewPath', pathTileIds, endingTileIds);
    this.island.setPreviewPath(pathTileIds, endingTileIds);
  }

  triggerTilePulse(tileId: string, colorHex?: string): void {
    this.fx('triggerTilePulse', tileId, colorHex);
    this.island.triggerTilePulse(tileId, colorHex);
    this.scheduleTileEffectForPulse(tileId);
  }

  /**
   * Landing hook without flow changes: App pulses the landed tile on every
   * tile resolution (and the start/star tile when passing through). Defer
   * one microtask so the outcome signals App emits in the same synchronous
   * block (coin gain/loss, item, celebrate/fall, warp carry, duel start)
   * are known before choosing the performance. Pulses that are not a
   * landing — e.g. the relocated star tile, where the focused actor is
   * standing elsewhere — are ignored.
   */
  private scheduleTileEffectForPulse(tileId: string, attempt = 0): void {
    queueMicrotask(() => {
      if (this.disposed || this.activeWarpCarry) return;
      if (this.duelActive || this.podiumActive || this.turnOrderLineupActive) return;
      const tile = this.board.tiles.find((t) => t.id === tileId);
      if (!tile) return;
      // Warp tiles are performed by the carry rig, not a stationary effect.
      if (tile.type === 'warp' || tile.type === 'random-warp') return;

      let actor = this.focusedPlayerId ? this.actors.get(this.focusedPlayerId) : undefined;
      if (!actor || actor.currentTileId !== tileId) {
        const onTile = [...this.actors.values()].filter((a) => a.currentTileId === tileId);
        const signalled = onTile.find((a) => this.landingSignals?.playerId === a.playerId);
        actor = signalled ?? (onTile.length === 1 ? onTile[0] : undefined);
      }
      if (!actor || actor.currentTileId !== tileId || actor.isHopping) {
        // Guest: pulse FX can arrive while the actor is still hopping to
        // the tile (host pulses after landing). Retry instead of dropping
        // the model performance (claw/gift/coins...).
        if (attempt < 20) window.setTimeout(() => this.scheduleTileEffectForPulse(tileId, attempt + 1), 90);
        return;
      }

      const kind = resolveTileEffectKind(tile);
      const key = `${actor.playerId}:${tileId}:${kind}`;
      const now = performance.now();
      if (key === this.lastTileEffectKey && now - this.lastTileEffectAtMs < 700) return;

      const signals = this.landingSignals;
      const fresh = signals && signals.playerId === actor.playerId && now - signals.atMs < 600;
      this.playTileEffectAnimation(actor.playerId, tileId, {
        kind,
        coinDeltaSign: fresh ? signals.coinDeltaSign : 0,
        receivedItem: fresh ? signals.receivedItem : false,
        hint: fresh ? signals.hint : null,
      });
    });
  }

  triggerStarCelebration(playerId: string): void {
    this.fx('triggerStarCelebration', playerId);
    const actor = this.actors.get(playerId);
    const pos = actor ? actor.model.joints.root.position : new THREE.Vector3(0, 1, 0);
    this.island.triggerStarCelebration(pos);
    this.particles.emit('star-gain', { x: pos.x, y: pos.y + 1.15, z: pos.z });
    this.cameraTransition.triggerShake(0.42, 0.34);
    if (actor) {
      // Full star performance: descending giant star, halo, reach-up pose.
      const played = this.playTileEffectAnimation(playerId, actor.currentTileId, {
        kind: 'star-purchase',
        hint: 'celebrate',
      });
      if (!played) {
        AnimationManager.triggerContextAnimation(actor.animator, 'celebrate', {
          oneShot: true,
          durationSec: 1.8,
        });
      }
    }
  }

  focusBranchRoute(tileIds: string[]): void {
    this.fx('focusBranchRoute', tileIds);
    if (tileIds.length === 0) return;
    const box = new THREE.Box3();
    for (const id of tileIds.slice(0, 5)) {
      const tile = this.board.tiles.find((t) => t.id === id);
      if (tile) box.expandByPoint(new THREE.Vector3(...tile.position));
    }
    if (box.isEmpty()) return;

    const actor = this.focusedPlayerId ? this.actors.get(this.focusedPlayerId) : null;
    const actorPos = actor ? actor.model.joints.root.position : new THREE.Vector3(0, 0.7, 0);
    const center = new THREE.Vector3();
    box.getCenter(center);

    // Frame from behind the active player looking down the candidate branch route
    const dx = center.x - actorPos.x;
    const dz = center.z - actorPos.z;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len;
    const dirZ = dz / len;

    this.branchFocusTarget.set(
      actorPos.x * 0.45 + center.x * 0.55,
      Math.max(0.85, (actorPos.y + center.y) * 0.5 + 0.3),
      actorPos.z * 0.45 + center.z * 0.55,
    );
    this.branchFocusCamPos.set(
      actorPos.x - dirX * 5.6 + dirZ * 1.4,
      Math.max(actorPos.y + 6.4, 7.2),
      actorPos.z - dirZ * 5.6 - dirX * 1.4,
    );
    resolveCameraObstacles(this.branchFocusCamPos, this.branchFocusTarget, this.island);
    this.cameraMode = 'branch-preview';
  }

  private getDiceAnchor(playerId: string): THREE.Vector3 {
    const actor = this.actors.get(playerId);
    return actor ? actor.model.joints.root.position : new THREE.Vector3(0, 1, 0);
  }

  showReadyDice(playerId: string, count: number): void {
    this.fx('showReadyDice', playerId, count);
    const anchor = this.getDiceAnchor(playerId);
    this.dice.showReady(anchor, count, this.camera.position, this.camera.up);
  }

  startInteractiveDiceSpin(): void {
    this.fx('startInteractiveDiceSpin');
    this.dice.startSpinning();
  }

  stopInteractiveDiceRoll(values: number[], onDone: () => void, playerId?: string): void {
    this.fx('stopInteractiveDiceRoll', values, playerId);
    // Guest/AI: die may never have been shown (or anchored to a previous
    // player) — anchor it above the rolling player before revealing.
    if (playerId) {
      const anchor = this.getDiceAnchor(playerId);
      if (!this.dice.root.visible) this.dice.showReady(anchor, values.length, this.camera.position, this.camera.up);
      this.focusedPlayerId = playerId;
    }
    const focused = this.focusedPlayerId ? this.actors.get(this.focusedPlayerId) : null;
    if (focused) {
      AnimationManager.triggerContextAnimation(focused.animator, 'roll-dice', { oneShot: true });
    }
    this.dice.stopAndReveal(values, this.camera.position, this.camera.up, () => {
      const pos = this.dice.root.position;
      this.particles.emit('dice-stop', { x: pos.x, y: pos.y + 0.3, z: pos.z });
      this.cameraTransition.triggerShake(0.24, 0.22);
      onDone();
    });
  }

  rollDiceForPlayer(playerId: string, values: number[], onDone: () => void): void {
    this.fx('rollDiceForPlayer', playerId, values);
    const anchor = this.getDiceAnchor(playerId);
    const actor = this.actors.get(playerId);
    if (actor) {
      AnimationManager.triggerContextAnimation(actor.animator, 'roll-dice', { oneShot: true });
    }
    this.dice.rollImmediate(anchor, values, this.camera.position, this.camera.up, () => {
      const pos = this.dice.root.position;
      this.particles.emit('dice-stop', { x: pos.x, y: pos.y + 0.3, z: pos.z });
      this.cameraTransition.triggerShake(0.24, 0.22);
      onDone();
    });
  }

  hideDice(): void {
    this.fx('hideDice');
    this.dice.hide();
  }

  enterTurnOrderLineup(players: PlayerConfig[]): void {
    this.fx('enterTurnOrderLineup', players);
    this.detachTileEffectPose();
    this.disposeTurnOrderDice();
    this.turnOrderLineupActive = true;
    const [ax, ay, az] = this.island.getLineupAnchor?.() ?? [0, 0.68, 5.8];
    this.turnOrderAnchor.set(ax, ay, az);

    const aspectScale = this.camera.aspect < 1 ? 1.32 : 1.0;
    const dist = 7.4 * aspectScale;
    this.desiredTarget.set(ax, ay + 1.15, az);
    this.desiredCamPos.set(ax, ay + 2.55 * aspectScale, az + dist);

    const spacing = players.length >= 4 ? 1.72 : 1.95;
    players.forEach((p, idx) => {
      const actor = this.actors.get(p.id);
      const ox = (idx - (players.length - 1) / 2) * spacing;
      const pos = new THREE.Vector3(ax + ox, ay, az);
      if (actor) {
        actor.isHopping = false;
        actor.targetWorldPos.copy(pos);
        actor.model.joints.root.position.copy(pos);
        actor.prevWorldPos.copy(pos);
        actor.desiredHeadingYaw = 0;
        actor.model.joints.root.rotation.y = 0;
        actor.animator.setAnimation('idle');
      }

      const die = new Dice3D(this.maxAniso);
      this.scene.add(die.root);
      die.showReady(pos, 1, this.desiredCamPos, this.camera.up);
      this.turnOrderDiceMap.set(p.id, die);
    });

    this.cameraMode = 'turn-order-lineup';
    this.focusedPlayerId = null;
  }

  startTurnOrderSpin(playerId: string): void {
    this.fx('startTurnOrderSpin', playerId);
    const die = this.turnOrderDiceMap.get(playerId);
    die?.startSpinning();
    const actor = this.actors.get(playerId);
    actor?.animator.setAnimation('roll-dice');
  }

  stopTurnOrderRoll(playerId: string, value: number, onDone: () => void): void {
    this.fx('stopTurnOrderRoll', playerId, value);
    const die = this.turnOrderDiceMap.get(playerId);
    const actor = this.actors.get(playerId);
    if (!die) {
      onDone();
      return;
    }
    die.stopAndReveal([value], this.camera.position, this.camera.up, () => {
      if (actor) {
        const p = actor.model.joints.root.position;
        this.particles.emit('dice-stop', { x: p.x, y: p.y + 1.8, z: p.z });
        this.cameraTransition.triggerShake(0.22, 0.2);
        AnimationManager.triggerContextAnimation(actor.animator, 'celebrate', { oneShot: true });
      }
      onDone();
    });
  }

  exitTurnOrderLineup(): void {
    this.fx('exitTurnOrderLineup');
    this.turnOrderLineupActive = false;
    this.disposeTurnOrderDice();
    this.syncTileOccupancyPositions(true);
    for (const actor of this.actors.values()) {
      actor.animator.setAnimation('idle');
    }
  }

  private disposeTurnOrderDice(): void {
    for (const die of this.turnOrderDiceMap.values()) {
      this.scene.remove(die.root);
      die.dispose();
    }
    this.turnOrderDiceMap.clear();
  }

  /** Podium slot X by sorted position: visual order 2-1-3 (4 players: 4-2-1-3). */
  private podiumSlotX(sortedIndex: number, count: number, spacing: number): number {
    const visualPosBySorted: Record<number, number[]> = {
      1: [0],
      2: [1, 0],
      3: [1, 0, 2],
      4: [2, 1, 3, 0],
    };
    const visualPos = visualPosBySorted[count]?.[sortedIndex] ?? sortedIndex;
    return (visualPos - (count - 1) / 2) * spacing;
  }

  enterPodiumCeremony(
    playersInOrder: { playerId: string; stars: number; rank: number }[],
    stage: 'grounded' | 'stars' | 'award-reveal' | 'crowned' = 'grounded',
  ): void {
    this.fx('enterPodiumCeremony', playersInOrder, stage);
    this.detachTileEffectPose();
    this.exitPodiumCeremony(false);
    this.endBattleDuelCeremony(false);
    this.turnOrderLineupActive = false;
    this.disposeTurnOrderDice();
    this.hideDice();
    this.podiumActive = true;

    const [ax, ay, az] = this.island.getLineupAnchor?.() ?? [0, 0.68, 5.8];
    this.podiumAnchor.set(ax, ay, az);
    this.podiumChampionOffset.set(0, 1.38, 0);

    const podiumRoot = new THREE.Group();
    podiumRoot.name = 'AwardCeremonyPodium';
    podiumRoot.position.set(ax, ay, az);
    this.scene.add(podiumRoot);
    this.podiumRoot = podiumRoot;

    // Grounded celebratory base deck
    const deckGeo = new THREE.CylinderGeometry(3.85, 4.1, 0.24, 36);
    const deckMat = new THREE.MeshStandardMaterial({
      color: '#FFF7E8',
      roughness: 0.42,
      metalness: 0.06,
    });
    this.podiumGeometries.push(deckGeo);
    this.podiumMaterials.push(deckMat);
    const deckMesh = new THREE.Mesh(deckGeo, deckMat);
    deckMesh.position.y = -0.12;
    deckMesh.receiveShadow = true;
    deckMesh.castShadow = true;
    podiumRoot.add(deckMesh);

    const count = Math.max(1, playersInOrder.length);
    const spacing = count >= 4 ? 1.65 : 1.95;
    const unitColGeo = new THREE.CylinderGeometry(0.62, 0.67, 1, 28);
    const rimGeo = new THREE.TorusGeometry(0.61, 0.042, 12, 30);
    rimGeo.rotateX(Math.PI / 2);
    this.podiumGeometries.push(unitColGeo, rimGeo);

    const sortedByRank = [...playersInOrder].sort((a, b) => a.rank - b.rank);
    const slotXByPlayerId = new Map(
      sortedByRank.map((entry, sortedIdx) => [
        entry.playerId,
        this.podiumSlotX(sortedIdx, count, spacing),
      ]),
    );

    playersInOrder.forEach((entry) => {
      const actor = this.actors.get(entry.playerId);
      const slotX = slotXByPlayerId.get(entry.playerId) ?? 0;
      const slotZ = 0.12;
      const playerTint = actor ? actor.colorHex : '#94A3B8';

      const bodyMat = new THREE.MeshStandardMaterial({
        color: '#F1F5F9',
        roughness: 0.26,
        metalness: 0.36,
      });
      const rimMat = new THREE.MeshStandardMaterial({
        color: playerTint,
        roughness: 0.2,
        metalness: 0.72,
      });
      this.podiumMaterials.push(bodyMat, rimMat);

      const colMesh = new THREE.Mesh(unitColGeo, bodyMat);
      colMesh.scale.set(1, 0.06, 1);
      colMesh.position.set(slotX, 0.03, slotZ);
      colMesh.castShadow = true;
      colMesh.receiveShadow = true;

      const rimMesh = new THREE.Mesh(rimGeo, rimMat);
      rimMesh.position.set(slotX, 0.06, slotZ);
      podiumRoot.add(colMesh, rimMesh);

      this.podiumColumns.set(entry.playerId, {
        playerId: entry.playerId,
        slotX,
        slotZ,
        cylinderMesh: colMesh,
        rimMesh,
        bodyMat,
        rimMat,
        currentHeight: 0.06,
        targetHeight: 0.06,
        targetBodyColor: new THREE.Color('#F1F5F9'),
        targetRimColor: new THREE.Color(playerTint),
      });

      if (actor) {
        const worldPos = new THREE.Vector3(ax + slotX, ay + 0.06, az + slotZ);
        actor.isHopping = false;
        actor.targetWorldPos.copy(worldPos);
        actor.model.joints.root.position.copy(worldPos);
        actor.prevWorldPos.copy(worldPos);
        actor.desiredHeadingYaw = 0;
        actor.model.joints.root.rotation.y = 0;
        actor.animator.setAnimation('idle');
      }
    });

    this.podiumCrown = createCeremonyCrown();
    this.podiumCrown.group.visible = false;
    this.podiumCrownVisible = false;
    podiumRoot.add(this.podiumCrown.group);

    this.updateCeremonyElevations(playersInOrder, stage, []);
  }

  updateCeremonyElevations(
    rankedPlayers: { playerId: string; stars: number; rank: number }[],
    stage: 'grounded' | 'stars' | 'award-reveal' | 'crowned',
    highlightedIds: string[] = [],
  ): void {
    this.fx('updateCeremonyElevations', rankedPlayers, stage, highlightedIds);
    if (!this.podiumActive) return;

    const maxStars = Math.max(1, ...rankedPlayers.map((p) => p.stars));
    const unitPerStar = maxStars > 5 ? 2.1 / maxStars : 0.4;
    const highlightSet = new Set(highlightedIds);

    let championSlotX = 0;
    let championHeight = 0.2;
    let championSlotZ = 0.12;
    let foundChamp = false;

    // Crowned: re-slot by final rank (bonus-star awards may have flipped the
    // order since the ceremony started) and settle onto the 1/2/3 podium.
    if (stage === 'crowned') {
      const count = Math.max(1, rankedPlayers.length);
      const spacing = count >= 4 ? 1.65 : 1.95;
      [...rankedPlayers]
        .sort((a, b) => a.rank - b.rank)
        .forEach((entry, sortedIdx) => {
          const col = this.podiumColumns.get(entry.playerId);
          if (!col) return;
          col.slotX = this.podiumSlotX(sortedIdx, count, spacing);
          const actor = this.actors.get(entry.playerId);
          if (actor) {
            actor.targetWorldPos.x = this.podiumAnchor.x + col.slotX;
            actor.targetWorldPos.z = this.podiumAnchor.z + col.slotZ;
          }
        });
    }

    const podiumHeightByRank = (rank: number): number =>
      rank === 1 ? 1.6 : rank === 2 ? 1.1 : rank === 3 ? 0.72 : 0.3;

    for (const entry of rankedPlayers) {
      const col = this.podiumColumns.get(entry.playerId);
      const actor = this.actors.get(entry.playerId);
      if (!col) continue;

      const targetH =
        stage === 'grounded'
          ? 0.06
          : stage === 'crowned'
            ? podiumHeightByRank(entry.rank)
            : 0.08 + entry.stars * unitPerStar;
      col.targetHeight = targetH;

      const isChamp = entry.rank === 1 && stage === 'crowned';
      const isHighlighted = highlightSet.has(entry.playerId);

      if (isChamp) {
        col.targetBodyColor.set('#FFBA08');
        col.targetRimColor.set('#FFE066');
      } else if (stage === 'crowned' && entry.rank === 2) {
        col.targetBodyColor.set('#CBD5E1');
        col.targetRimColor.set('#F1F5F9');
      } else if (stage === 'crowned' && entry.rank === 3) {
        col.targetBodyColor.set('#CD7F32');
        col.targetRimColor.set('#E8A15C');
      } else if (isHighlighted) {
        col.targetBodyColor.set('#FDE047');
        col.targetRimColor.set('#F59E0B');
      } else {
        col.targetBodyColor.set('#F8FAFC');
        col.targetRimColor.set(actor?.colorHex ?? '#94A3B8');
      }

      if (isHighlighted) {
        this.particles.emit('star-gain', {
          x: this.podiumAnchor.x + col.slotX,
          y: this.podiumAnchor.y + targetH + 1.0,
          z: this.podiumAnchor.z + col.slotZ,
        });
        if (actor) {
          AnimationManager.triggerContextAnimation(actor.animator, 'celebrate', {
            oneShot: true,
            durationSec: 1.4,
            returnTo: 'idle',
          });
        }
      }

      if (entry.rank === 1 && !foundChamp) {
        foundChamp = true;
        championSlotX = col.slotX;
        championHeight = targetH;
        championSlotZ = col.slotZ;
      }

      if (actor && stage === 'crowned') {
        if (entry.rank === 1) {
          actor.animator.setAnimation('win');
        } else if (entry.rank <= 3) {
          actor.animator.setAnimation('celebrate');
        } else {
          actor.animator.setAnimation('wave');
        }
      }
    }

    this.podiumChampionOffset.set(championSlotX, championHeight + 0.35, championSlotZ);

    if (this.podiumCrown) {
      if (stage === 'crowned') {
        this.podiumCrownVisible = true;
        this.podiumCrown.group.visible = true;
        this.podiumCrownTarget.set(championSlotX, championHeight + 1.42, championSlotZ);
        if (this.podiumCrown.group.position.y < championHeight + 0.8) {
          this.podiumCrown.group.position.set(championSlotX, championHeight + 3.2, championSlotZ);
        }
        this.particles.emit('victory', {
          x: this.podiumAnchor.x + championSlotX,
          y: this.podiumAnchor.y + championHeight + 1.6,
          z: this.podiumAnchor.z + championSlotZ,
        });
        this.particles.emit('confetti', {
          x: this.podiumAnchor.x,
          y: this.podiumAnchor.y + 3.2,
          z: this.podiumAnchor.z,
        });
        // Firework volley over the whole podium (periodic bursts continue in animate)
        for (const dx of [-2.4, 0, 2.4]) {
          this.particles.emit('firework', {
            x: this.podiumAnchor.x + dx,
            y: this.podiumAnchor.y + 3.1 + Math.abs(dx) * 0.18,
            z: this.podiumAnchor.z - 0.8,
          });
        }
      } else {
        this.podiumCrownVisible = false;
        this.podiumCrown.group.visible = false;
      }
    }

    const camStage: CeremonyCameraStage =
      stage === 'grounded' ? 'wide' : stage === 'crowned' ? 'champion' : 'mid';
    this.setPodiumCameraStage(camStage);
    if (highlightedIds.length > 0) {
      this.cameraTransition.triggerShake(0.22, 0.2);
    }
  }

  setPodiumCameraStage(stage: CeremonyCameraStage): void {
    this.fx('setPodiumCameraStage', stage);
    if (!this.podiumActive) return;
    const pose = CameraTransitionManager.computeCeremonyPose(
      stage,
      this.podiumAnchor,
      this.podiumChampionOffset,
    );
    this.desiredTarget.copy(pose.lookAt);
    this.desiredCamPos.copy(pose.position);
    this.cameraMode =
      stage === 'wide'
        ? 'podium-wide'
        : stage === 'mid'
          ? 'podium-mid'
          : 'podium-champion';
    if (stage === 'champion') {
      this.particles.emit('firework', {
        x: this.podiumAnchor.x + this.podiumChampionOffset.x,
        y: this.podiumAnchor.y + this.podiumChampionOffset.y + 1.8,
        z: this.podiumAnchor.z + this.podiumChampionOffset.z,
      });
      this.cameraTransition.triggerShake(0.28, 0.26);
    }
  }

  exitPodiumCeremony(restoreTiles = true): void {
    this.fx('exitPodiumCeremony', restoreTiles);
    this.podiumActive = false;
    this.podiumCrownVisible = false;
    this.podiumColumns.clear();
    if (this.podiumCrown) {
      this.podiumCrown.dispose();
      this.podiumCrown = null;
    }
    if (this.podiumRoot) {
      this.scene.remove(this.podiumRoot);
      this.podiumRoot = null;
    }
    this.podiumGeometries.forEach((g) => g.dispose());
    this.podiumGeometries = [];
    this.podiumMaterials.forEach((m) => m.dispose());
    this.podiumMaterials = [];
    if (restoreTiles) {
      this.syncTileOccupancyPositions(true);
      for (const actor of this.actors.values()) {
        actor.animator.setAnimation('idle');
      }
    }
  }

  setCameraMode(mode: BoardCameraMode, focusPlayerId: string | null = null): void {
    this.fx('setCameraMode', mode, focusPlayerId);
    // Lineup/podium/duel own the camera; stray event/turn camera calls
    // (guest FX mirroring especially) must not yank it away mid-ceremony.
    if (this.turnOrderLineupActive && mode !== 'turn-order-lineup') return;
    if (this.podiumActive && !mode.startsWith('podium')) return;
    if (this.duelActive && mode !== 'duel-focus') return;
    const playerChanged = focusPlayerId !== null && focusPlayerId !== this.focusedPlayerId;
    this.cameraMode = mode;
    this.focusedPlayerId = focusPlayerId;

    if (focusPlayerId) {
      const actor = this.actors.get(focusPlayerId);
      if (actor) {
        if (!actor.isHopping) {
          actor.desiredHeadingYaw = this.getOutgoingHeadingYaw(actor.currentTileId);
        }
        if (!this.chaseYawInitialized) {
          this.chaseYaw = actor.desiredHeadingYaw;
          this.chaseYawInitialized = true;
        }
      }
    }

    if (playerChanged && mode === 'turn-focus') {
      // Smooth arc pull-back when switching across the island to the next player
      this.turnSwitchArcUntilMs = performance.now() + 740;
    }
  }

  private updateCameraTargets(dt: number): void {
    if (this.cameraMode === 'duel-focus') {
      const aspectScale = this.camera.aspect < 1 ? 1.28 : 1.0;
      this.desiredTarget.set(
        this.duelAnchor.x,
        this.duelAnchor.y + 0.92,
        this.duelAnchor.z,
      );
      this.desiredCamPos.set(
        this.duelAnchor.x,
        this.duelAnchor.y + 2.45 * aspectScale,
        this.duelAnchor.z + 6.4 * aspectScale,
      );
      return;
    }

    if (this.cameraMode === 'overview') {
      const overview = this.island.getOverviewCamera();
      this.desiredTarget.copy(overview.target);
      this.desiredCamPos.copy(overview.position);
      return;
    }

    if (this.cameraMode === 'turn-order-lineup') {
      const aspectScale = this.camera.aspect < 1 ? 1.32 : 1.0;
      const dist = 7.4 * aspectScale;
      this.desiredTarget.set(
        this.turnOrderAnchor.x,
        this.turnOrderAnchor.y + 1.15,
        this.turnOrderAnchor.z,
      );
      this.desiredCamPos.set(
        this.turnOrderAnchor.x,
        this.turnOrderAnchor.y + 2.55 * aspectScale,
        this.turnOrderAnchor.z + dist,
      );
      return;
    }

    if (this.cameraMode === 'podium-wide' || this.cameraMode === 'podium-mid' || this.cameraMode === 'podium-champion') {
      const stage: CeremonyCameraStage =
        this.cameraMode === 'podium-wide'
          ? 'wide'
          : this.cameraMode === 'podium-mid'
            ? 'mid'
            : 'champion';
      const pose = CameraTransitionManager.computeCeremonyPose(
        stage,
        this.podiumAnchor,
        this.podiumChampionOffset,
      );
      this.desiredTarget.copy(pose.lookAt);
      this.desiredCamPos.copy(pose.position);
      return;
    }

    if (this.cameraMode === 'branch-preview') {
      this.desiredTarget.copy(this.branchFocusTarget);
      this.desiredCamPos.copy(this.branchFocusCamPos);
      resolveCameraObstacles(this.desiredCamPos, this.desiredTarget, this.island);
      return;
    }

    const actor = this.focusedPlayerId ? this.actors.get(this.focusedPlayerId) : null;
    if (actor) {
      _actorPos.copy(actor.model.joints.root.position);
    } else {
      _actorPos.set(0, 0.7, 0);
    }

    const headingYaw = actor ? actor.desiredHeadingYaw : 0;
    if (!this.chaseYawInitialized) {
      this.chaseYaw = headingYaw;
      this.chaseYawInitialized = true;
    } else {
      const yawFollowRate = this.cameraMode === 'follow-player' ? 2.8 : 2.2;
      this.chaseYaw = dampAngle(this.chaseYaw, headingYaw, yawFollowRate, dt);
    }

    // Forward vector along smoothed chase direction & right vector for subtle shoulder framing
    _camForward.set(Math.sin(this.chaseYaw), 0, Math.cos(this.chaseYaw)).normalize();
    _camRight.set(_camForward.z, 0, -_camForward.x);

    const speed = actor ? actor.smoothedSpeed : 0;
    const speedZoomOut = THREE.MathUtils.clamp(speed * 0.14, 0, 0.9);
    const aspectScale = this.camera.aspect < 1 ? 1.18 : 1.0;

    if (this.cameraMode === 'turn-focus') {
      const now = performance.now();
      const arcRemaining = Math.max(0, (this.turnSwitchArcUntilMs - now) / 740);
      const arcLift = Math.sin(arcRemaining * Math.PI) * 3.4;
      const dist = (5.7 + arcLift * 0.9) * aspectScale;
      const height = _actorPos.y + 3.45 + arcLift * 0.75;

      this.desiredTarget.set(
        _actorPos.x + _camForward.x * 1.45,
        _actorPos.y + 0.95,
        _actorPos.z + _camForward.z * 1.45,
      );
      this.desiredCamPos.set(
        _actorPos.x - _camForward.x * dist + _camRight.x * 1.15,
        height,
        _actorPos.z - _camForward.z * dist + _camRight.z * 1.15,
      );
    } else if (this.cameraMode === 'dice-closeup') {
      // Frame character + floating 3D D10 large and clear without snapping azimuth
      const dist = 4.9 * aspectScale;
      const height = _actorPos.y + 2.85;
      this.desiredTarget.set(
        _actorPos.x + _camForward.x * 0.45,
        _actorPos.y + 1.48,
        _actorPos.z + _camForward.z * 0.45,
      );
      this.desiredCamPos.set(
        _actorPos.x - _camForward.x * dist + _camRight.x * 1.85,
        height,
        _actorPos.z - _camForward.z * dist + _camRight.z * 1.85,
      );
    } else if (this.cameraMode === 'follow-player') {
      // True world-space chase cam trailing behind character & opening road space ahead
      const dist = (5.75 + speedZoomOut) * aspectScale;
      const height = _actorPos.y + 3.35 + speedZoomOut * 0.45;
      const lookAhead = 1.9 + speedZoomOut * 0.65;

      this.desiredTarget.set(
        _actorPos.x + _camForward.x * lookAhead,
        _actorPos.y + 0.9,
        _actorPos.z + _camForward.z * lookAhead,
      );
      this.desiredCamPos.set(
        _actorPos.x - _camForward.x * dist + _camRight.x * 0.95,
        height,
        _actorPos.z - _camForward.z * dist + _camRight.z * 0.95,
      );
    } else if (this.cameraMode === 'event-focus') {
      const dist = 5.2 * aspectScale;
      const height = _actorPos.y + 3.05;
      this.desiredTarget.set(
        _actorPos.x + _camForward.x * 0.55,
        _actorPos.y + 1.1,
        _actorPos.z + _camForward.z * 0.55,
      );
      this.desiredCamPos.set(
        _actorPos.x - _camForward.x * dist - _camRight.x * 1.45,
        height,
        _actorPos.z - _camForward.z * dist - _camRight.z * 1.45,
      );
    }

    resolveCameraObstacles(this.desiredCamPos, this.desiredTarget, this.island);
  }

  updateSettings(settings: GameSettings): void {
    this.settings = { ...settings };
    this.applyPixelRatio();
    performanceManager.updateShadowLight(this.sunLight, this.settings.graphicsQuality);
    this.particles.setQuality(this.settings.graphicsQuality, this.settings.effectsQuality);
    this.cameraTransition.setShakeLevel(this.settings.cameraShake);
  }

  private applyPixelRatio(): void {
    const budget = performanceManager.getQualityBudget(
      this.settings.graphicsQuality,
      this.settings.effectsQuality,
    );
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, budget.maxPixelRatio));
    this.renderer.shadowMap.enabled = budget.shadowsEnabled;
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? Math.min(68, 44 / Math.max(0.65, aspect)) : 44;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.applyPixelRatio();
    this.renderer.render(this.scene, this.camera);
  };

  private startLoop(): void {
    this.stopLoop();
    const now = performance.now();
    this.startTimeMs = now;
    this.lastTimeMs = now;
    this.tick();
  }

  private stopLoop(): void {
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 110);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 8);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 110);
      }
    };
    this.frameId = window.setTimeout(poll, 8);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const delta = Math.max(0.001, (now - this.lastTimeMs) / 1000);
    const elapsed = (now - this.startTimeMs) / 1000;
    this.lastTimeMs = now;
    const dt = Math.min(delta, 0.05);

    this.island.update(elapsed, dt);
    this.monsterRig.update(dt, elapsed);
    this.dice.updateCameraReference(this.camera.position, this.camera.up);
    this.dice.update(dt);
    for (const die of this.turnOrderDiceMap.values()) {
      die.updateCameraReference(this.camera.position, this.camera.up);
      die.update(dt);
    }

    if (this.duelActive) {
      this.duelStage?.update(dt, elapsed);
      if (this.duelChallengerDie) {
        this.duelChallengerDie.updateCameraReference(this.camera.position, this.camera.up);
        this.duelChallengerDie.update(dt);
      }
      if (this.duelOpponentDie) {
        this.duelOpponentDie.updateCameraReference(this.camera.position, this.camera.up);
        this.duelOpponentDie.update(dt);
      }
    }

    // Update transient 3D visual rituals (items, tile effects, warp carry)
    for (let i = this.activeRituals.length - 1; i >= 0; i--) {
      const ritual = this.activeRituals[i];
      const normT = Math.min(1, Math.max(0, (now - ritual.startedAtMs) / ritual.durationMs));
      try {
        ritual.update(normT, dt, elapsed);
      } catch {
        // A broken performance ends immediately; flow callbacks still fire.
        if (!ritual.completed) {
          ritual.completed = true;
          const cb = ritual.onComplete;
          ritual.dispose();
          this.activeRituals.splice(i, 1);
          cb?.();
        }
        continue;
      }
      if (normT >= 1 && !ritual.completed) {
        ritual.completed = true;
        const cb = ritual.onComplete;
        ritual.dispose();
        this.activeRituals.splice(i, 1);
        cb?.();
      }
    }

    // Update ground-up dynamic ceremony elevation columns & floating crown
    if (this.podiumActive) {
      const heightLambda = 4.6;
      const colorFactor = 1 - Math.exp(-5.5 * dt);
      for (const col of this.podiumColumns.values()) {
        col.currentHeight = THREE.MathUtils.damp(
          col.currentHeight,
          col.targetHeight,
          heightLambda,
          dt,
        );
        col.cylinderMesh.scale.y = Math.max(0.04, col.currentHeight);
        col.cylinderMesh.position.y = col.currentHeight * 0.5;
        col.cylinderMesh.position.x = THREE.MathUtils.damp(
          col.cylinderMesh.position.x,
          col.slotX,
          heightLambda,
          dt,
        );
        col.rimMesh.position.y = col.currentHeight;
        col.rimMesh.position.x = col.cylinderMesh.position.x;
        col.bodyMat.color.lerp(col.targetBodyColor, colorFactor);
        col.rimMat.color.lerp(col.targetRimColor, colorFactor);

        const actor = this.actors.get(col.playerId);
        if (actor) {
          actor.targetWorldPos.y = this.podiumAnchor.y + col.currentHeight;
          actor.model.joints.root.position.y = actor.targetWorldPos.y;
        }
      }

      if (this.podiumCrown && this.podiumCrownVisible) {
        this.podiumCrown.group.position.lerp(this.podiumCrownTarget, 1 - Math.exp(-5.2 * dt));
        this.podiumCrown.group.rotation.y += dt * 1.85;
        if (now - this.lastCeremonyFireworkMs > 1350) {
          this.lastCeremonyFireworkMs = now;
          const spreadX = (Math.random() - 0.5) * 4.2;
          this.particles.emit('firework', {
            x: this.podiumAnchor.x + spreadX,
            y: this.podiumAnchor.y + 2.5 + Math.random() * 1.0,
            z: this.podiumAnchor.z - 0.6 + (Math.random() - 0.5) * 1.2,
          });
          this.particles.emit('confetti', {
            x: this.podiumAnchor.x,
            y: this.podiumAnchor.y + 3.2,
            z: this.podiumAnchor.z,
          });
        }
      }
    }
    this.particles.update(dt);

    for (const actor of this.actors.values()) {
      actor.prevWorldPos.copy(actor.model.joints.root.position);
      actor.model.joints.root.rotation.y = dampAngle(
        actor.model.joints.root.rotation.y,
        actor.desiredHeadingYaw + actor.ritualSpinYaw,
        12,
        dt,
      );
      actor.model.joints.root.scale.set(
        0.62 * actor.scaleMul * actor.ritualSquashXZ,
        0.62 * actor.scaleMul * actor.ritualSquashY,
        0.62 * actor.scaleMul * actor.ritualSquashXZ,
      );

      if (actor.ritualWorldPos) {
        // Warp carry: the rig drives the actor through the air.
        actor.model.joints.root.position.copy(actor.ritualWorldPos);
      } else if (actor.isHopping) {
        const t = Math.min(1, (now - actor.hopStartMs) / 330);
        actor.model.joints.root.position.lerpVectors(actor.hopStartPos, actor.hopEndPos, t);
        actor.model.joints.root.position.y += Math.sin(t * Math.PI) * 0.7;

        if (t >= 1) {
          actor.isHopping = false;
          actor.model.joints.root.position.copy(actor.hopEndPos);
          AnimationManager.triggerContextAnimation(actor.animator, 'land', {
            oneShot: true,
            durationSec: 0.35,
            returnTo: 'idle',
          });
          const cb = actor.onHopFinished;
          actor.onHopFinished = undefined;
          cb?.();
        }
      } else {
        actor.model.joints.root.position.lerp(actor.targetWorldPos, 1 - Math.exp(-10 * dt));
        if (actor.ritualYOffset !== 0) {
          actor.model.joints.root.position.y = actor.targetWorldPos.y + actor.ritualYOffset;
        }
      }

      actor.velocity
        .subVectors(actor.model.joints.root.position, actor.prevWorldPos)
        .divideScalar(Math.max(0.001, dt));
      const planarSpeed = Math.hypot(actor.velocity.x, actor.velocity.z);
      actor.smoothedSpeed = THREE.MathUtils.damp(actor.smoothedSpeed, planarSpeed, 8, dt);

      actor.animator.update(dt);
    }

    this.updateCameraTargets(dt);
    const targetSpeed =
      this.cameraMode === 'overview'
        ? 3.2
        : this.cameraMode === 'follow-player'
          ? 6.4
          : 4.8;
    const posSpeed =
      this.cameraMode === 'overview'
        ? 2.9
        : this.cameraMode === 'follow-player'
          ? 5.6
          : 4.2;

    this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.desiredTarget.x, targetSpeed, dt);
    this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.desiredTarget.y, targetSpeed, dt);
    this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.desiredTarget.z, targetSpeed, dt);

    this.cameraTransition.setTarget(this.desiredCamPos, this.controls.target);
    this.cameraTransition.update(this.camera, dt, posSpeed, false);
    if (!this.podiumActive && !this.duelActive) {
      resolveCameraObstacles(this.camera.position, this.controls.target, this.island);
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  dispose(): void {
    this.disposed = true;
    this.stopLoop();
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();

    this.activeTileEffect?.finish(false);
    this.activeTileEffect = null;
    this.activeWarpCarry?.finish(false);
    this.activeWarpCarry = null;
    for (const ritual of this.activeRituals) {
      ritual.dispose();
    }
    this.activeRituals = [];
    this.endBattleDuelCeremony(false);

    for (const actor of this.actors.values()) {
      actor.model.dispose();
    }
    this.actors.clear();
    this.ringGeo.dispose();
    this.ringMaterials.forEach((m) => m.dispose());
    this.clearBananaTrapMeshes();

    this.exitPodiumCeremony(false);
    this.particles.dispose();
    this.monsterRig.dispose();
    this.dice.dispose();
    this.disposeTurnOrderDice();
    this.island.dispose();
    this.controls.dispose();
    if (this.scene.environment) {
      this.scene.environment.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
