import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AnimationManager } from '../animation/AnimationManager';
import { CharacterAnimator } from '../character/animation/CharacterAnimator';
import { createCharacterModel } from '../character/model/CharacterModel';
import type { CharacterModelInstance } from '../character/model/types';
import type { CharacterAnimationId, GameSettings } from '../core/types';
import { performanceManager } from '../performance/PerformanceManager';
import type { PlayerConfig, PlayerCosmetics } from '../players/types';
import { ParticleManager } from '../visual/ParticleManager';
import { createPartyEnvironment, type PartyEnvironmentHandles } from './PartyEnvironment';
import { OnlineRoomScene, type RoomInteractionKind, type RoomPick } from './OnlineRoomScene';

import type { ScreenId } from '../core/types';

export interface PartyStageOptions {
  container: HTMLElement;
  initialSettings: GameSettings;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

interface LobbyPedestalSlot {
  slotIndex: number;
  root: THREE.Group;
  pedestalMesh: THREE.Mesh;
  pedestalMat: THREE.MeshStandardMaterial;
  selectRing: THREE.Mesh;
  selectRingMat: THREE.MeshBasicMaterial;
  character: CharacterModelInstance;
  animator: CharacterAnimator;
  active: boolean;
  playerId: string | null;
  animState: 'idle' | 'joining' | 'leaving';
  animStartMs: number;
  basePos: THREE.Vector3;
}

export class PartyStageScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private character: CharacterModelInstance;
  private animator: CharacterAnimator;
  private env: PartyEnvironmentHandles;
  private particles: ParticleManager;
  private keyLight: THREE.DirectionalLight | null = null;
  private isSoftwareGl: boolean;

  private lobbyRoot = new THREE.Group();
  private onlineRoom = new OnlineRoomScene();
  private lobbySlots: LobbyPedestalSlot[] = [];
  private lobbyGeometries: THREE.BufferGeometry[] = [];
  private lobbyMaterials: THREE.Material[] = [];
  private selectedLobbyIndex = 0;
  private onSelectLobbyPlayerCb: ((slotIndex: number) => void) | null = null;

  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0 };

  private lastTimeMs = 0;
  private startTimeMs = 0;
  private frameId = 0;
  private disposed = false;

  private targetColor = new THREE.Color('#FF2E54');
  private desiredTarget = new THREE.Vector3(0, 0.92, 0);
  private desiredCamPos = new THREE.Vector3(0.45, 1.85, 4.6);
  private transitionActive = false;
  private userInteracting = false;
  private currentScreen: ScreenId = 'main-menu';
  private settings: GameSettings;

  private resizeObserver: ResizeObserver | null = null;
  private onContextLostCb?: () => void;
  private onContextRestoredCb?: () => void;

  constructor(options: PartyStageOptions) {
    this.container = options.container;
    this.settings = { ...options.initialSettings };
    this.onContextLostCb = options.onContextLost;
    this.onContextRestoredCb = options.onContextRestored;
    this.isSoftwareGl = performanceManager.detectSoftwareWebGL();

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const initBudget = performanceManager.getQualityBudget(
      this.settings.graphicsQuality,
      this.settings.effectsQuality,
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: initBudget.antialias,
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
    this.scene.fog = new THREE.FogExp2('#96D6FF', 0.01);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = envTarget.texture;
    // RoomEnvironment at full strength washes out the candy colors;
    // keep it as a soft fill so the sun/hemi lights shape the scene.
    this.scene.environmentIntensity = 0.55;
    roomEnv.dispose();
    pmremGenerator.dispose();

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    this.computeCameraFraming(width, height, true);
    this.camera.position.copy(this.desiredCamPos);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.copy(this.desiredTarget);
    this.controls.enablePan = false;
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 2.4;
    this.controls.maxDistance = 11.5;
    this.controls.minPolarAngle = 0.3;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.06;
    this.controls.autoRotate = !this.isSoftwareGl && this.settings.autoRotateStage;
    this.controls.autoRotateSpeed = 0.85;

    this.controls.addEventListener('start', () => {
      this.userInteracting = true;
      this.transitionActive = false;
    });
    this.controls.addEventListener('end', () => {
      this.userInteracting = false;
    });

    this.setupLighting();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.env = createPartyEnvironment(maxAniso);
    this.scene.add(this.env.group);
    this.particles = new ParticleManager(
      this.scene,
      this.settings.graphicsQuality,
      this.settings.effectsQuality,
    );

    this.character = createCharacterModel();
    this.scene.add(this.character.joints.root);
    this.animator = new CharacterAnimator(this.character.joints);

    this.buildLobbySlots();
    this.scene.add(this.lobbyRoot);
    this.scene.add(this.onlineRoom.root);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('resize', this.handleResize);

    // Ensure first frame renders immediately before entering async loop
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.startLoop();
  }

  private buildLobbySlots(): void {
    this.lobbyRoot.name = 'LobbyMultiPedestals';
    this.lobbyRoot.visible = false;

    const topGeo = new THREE.CylinderGeometry(0.68, 0.72, 0.14, 32);
    const baseGeo = new THREE.CylinderGeometry(0.75, 0.84, 0.24, 32);
    const goldRimGeo = new THREE.TorusGeometry(0.7, 0.038, 10, 32);
    goldRimGeo.rotateX(Math.PI / 2);
    const selectRingGeo = new THREE.RingGeometry(0.78, 0.94, 32);
    selectRingGeo.rotateX(-Math.PI / 2);
    this.lobbyGeometries.push(topGeo, baseGeo, goldRimGeo, selectRingGeo);

    const topMat = new THREE.MeshStandardMaterial({ color: '#FFFBF2', roughness: 0.3 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#FFC414',
      roughness: 0.18,
      metalness: 0.78,
    });
    this.lobbyMaterials.push(topMat, goldMat);

    const positions: [number, number, number][] = [
      [-2.75, -0.14, 0.45],
      [-0.95, -0.14, -0.15],
      [0.95, -0.14, -0.15],
      [2.75, -0.14, 0.45],
    ];

    for (let i = 0; i < 4; i++) {
      const root = new THREE.Group();
      root.name = `LobbySlot_${i}`;
      const basePos = new THREE.Vector3(...positions[i]);
      root.position.copy(basePos);
      root.visible = false;

      const pedestalMat = new THREE.MeshStandardMaterial({
        color: '#FF2E54',
        roughness: 0.26,
        metalness: 0.14,
        emissive: '#FF2E54',
        emissiveIntensity: 0.15,
      });
      const selectRingMat = new THREE.MeshBasicMaterial({
        color: '#FFD60A',
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
      });
      this.lobbyMaterials.push(pedestalMat, selectRingMat);

      const top = new THREE.Mesh(topGeo, topMat);
      top.position.y = -0.07;
      top.receiveShadow = true;
      top.castShadow = true;

      const pedestalMesh = new THREE.Mesh(baseGeo, pedestalMat);
      pedestalMesh.position.y = -0.22;
      pedestalMesh.castShadow = true;
      pedestalMesh.receiveShadow = true;

      const rim = new THREE.Mesh(goldRimGeo, goldMat);
      rim.position.y = -0.01;

      const selectRing = new THREE.Mesh(selectRingGeo, selectRingMat);
      selectRing.position.y = 0.02;
      selectRing.visible = false;

      const character = createCharacterModel();
      character.joints.root.scale.setScalar(0.84);
      character.joints.root.position.y = 0;

      const yawToCenter = Math.atan2(-basePos.x * 0.25, 3.4);
      character.joints.root.rotation.y = yawToCenter;

      root.add(top, pedestalMesh, rim, selectRing, character.joints.root);
      this.lobbyRoot.add(root);

      this.lobbySlots.push({
        slotIndex: i,
        root,
        pedestalMesh,
        pedestalMat,
        selectRing,
        selectRingMat,
        character,
        animator: new CharacterAnimator(character.joints),
        active: false,
        playerId: null,
        animState: 'idle',
        animStartMs: 0,
        basePos,
      });
    }
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight('#94D6FF', '#F8CC8F', 0.92);
    hemi.position.set(0, 15, 0);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFF4DA', 1.62);
    keyLight.position.set(4.5, 7.5, 5.2);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 22;
    keyLight.shadow.camera.left = -5.5;
    keyLight.shadow.camera.right = 5.5;
    keyLight.shadow.camera.top = 5.5;
    keyLight.shadow.camera.bottom = -5.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.keyLight = keyLight;
    performanceManager.updateShadowLight(keyLight, this.settings.graphicsQuality);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#FFE79E', 0.72);
    rimLight.position.set(-4.2, 3.8, -5.0);
    this.scene.add(rimLight);
  }

  private applyPixelRatio(): void {
    const budget = performanceManager.getQualityBudget(
      this.settings.graphicsQuality,
      this.settings.effectsQuality,
    );
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, budget.maxPixelRatio));
    this.renderer.shadowMap.enabled = budget.shadowsEnabled;
  }

  private computeCameraFraming(width: number, height: number, immediate = false): void {
    const isNarrowMobile = width < 768 && height >= width;
    if (this.currentScreen === 'player-setup') {
      if (isNarrowMobile) {
        this.desiredTarget.set(0, -0.45, 0.15);
        this.desiredCamPos.set(0, 2.55, 9.5);
      } else {
        this.desiredTarget.set(0, -1.05, 0.1);
        this.desiredCamPos.set(0, 2.1, 9.2);
      }
    } else if (this.currentScreen === 'online') {
      if (isNarrowMobile) {
        this.desiredTarget.set(0, -0.55, -0.3);
        this.desiredCamPos.set(0, 1.9, 9.6);
      } else {
        this.desiredTarget.set(0, -0.12, -0.3);
        this.desiredCamPos.set(0, 1.5, 7.55);
      }
    } else if (this.currentScreen === 'wardrobe') {
      if (isNarrowMobile) {
        this.desiredTarget.set(0, 0.25, 0);
        this.desiredCamPos.set(0.25, 1.42, 4.95);
      } else {
        this.desiredTarget.set(0.75, 0.88, 0);
        this.desiredCamPos.set(-0.62, 1.48, 3.95);
      }
    } else if (this.currentScreen !== 'main-menu') {
      if (isNarrowMobile) {
        this.desiredTarget.set(0, -0.3, 0);
        this.desiredCamPos.set(0.35, 1.42, 6.2);
      } else {
        this.desiredTarget.set(0.85, 0.78, 0);
        this.desiredCamPos.set(-0.75, 1.55, 5.1);
      }
    } else {
      if (isNarrowMobile) {
        this.desiredTarget.set(0, -0.25, 0);
        this.desiredCamPos.set(0.45, 1.45, 6.15);
      } else {
        this.desiredTarget.set(0.78, 0.72, 0);
        this.desiredCamPos.set(-0.55, 1.55, 5.05);
      }
    }

    if (!immediate) {
      this.transitionActive = true;
    }
  }

  private syncStageModeVisibility(): void {
    const isLobby = this.currentScreen === 'player-setup';
    const isOnlineRoom = this.currentScreen === 'online';
    this.lobbyRoot.visible = isLobby;
    this.onlineRoom.root.visible = isOnlineRoom;
    this.character.joints.root.visible = !isLobby && !isOnlineRoom;
    this.env.setShowcaseVisible(!isLobby && !isOnlineRoom);
    this.env.group.visible = !isOnlineRoom;
    this.scene.background = new THREE.Color(isOnlineRoom ? '#FFD9B8' : '#6BBFFF');
    if (this.controls) {
      this.controls.autoRotate =
        !isLobby && !isOnlineRoom && !this.isSoftwareGl && this.settings.autoRotateStage;
    }
  }

  /** Online lobby room: seated players in slot order (cosmetics synced). */
  setOnlineRoomPlayers(players: PlayerConfig[], readySlots: boolean[] = []): void {
    this.onlineRoom.setPlayers(players, readySlots);
  }

  playOnlineRoomInteraction(slot: number, kind: RoomInteractionKind, targetSlot?: number): void {
    this.onlineRoom.playInteraction(slot, kind, targetSlot);
  }

  pickOnlineRoom(clientX: number, clientY: number): RoomPick | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    return this.onlineRoom.pick(this.camera, ndc);
  }

  setScreen(screen: ScreenId): void {
    this.currentScreen = screen;
    this.syncStageModeVisibility();
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.computeCameraFraming(width, height, false);
  }

  setOnSelectLobbyPlayer(cb: ((slotIndex: number) => void) | null): void {
    this.onSelectLobbyPlayerCb = cb;
  }

  setLobbyPlayers(players: PlayerConfig[], selectedIndex: number): void {
    this.selectedLobbyIndex = selectedIndex;
    const now = performance.now();

    const count = Math.max(1, Math.min(4, players.length));
    const slotLayouts: Record<number, [number, number, number][]> = {
      1: [[0, -0.14, 0.2]],
      2: [
        [-1.25, -0.14, 0.15],
        [1.25, -0.14, 0.15],
      ],
      3: [
        [-2.05, -0.14, 0.3],
        [0, -0.14, -0.15],
        [2.05, -0.14, 0.3],
      ],
      4: [
        [-2.75, -0.14, 0.45],
        [-0.95, -0.14, -0.15],
        [0.95, -0.14, -0.15],
        [2.75, -0.14, 0.45],
      ],
    };
    const layout = slotLayouts[count] ?? slotLayouts[4];

    this.lobbySlots.forEach((slot, i) => {
      const player = players[i];
      if (player) {
        const targetCoord = layout[i] ?? [i * 1.6 - 2.4, -0.14, 0.2];
        slot.basePos.set(...targetCoord);
        slot.character.joints.root.rotation.y = Math.atan2(-targetCoord[0] * 0.22, 3.6);

        const wasInactive = !slot.active;
        const playerChanged = slot.playerId !== player.id;
        slot.active = true;
        slot.playerId = player.id;
        slot.root.visible = true;

        slot.pedestalMat.color.set(player.colorHex);
        slot.pedestalMat.emissive.set(player.colorHex);
        slot.character.applyCosmetics(player.cosmeticIds, player.colorHex);

        const isSelected = i === selectedIndex;
        slot.selectRing.visible = isSelected;
        slot.pedestalMat.emissiveIntensity = isSelected ? 0.42 : 0.14;

        if (wasInactive || playerChanged) {
          slot.animState = 'joining';
          slot.animStartMs = now;
          slot.animator.setAnimation('jump');
          this.particles.emit('sparkle', {
            x: slot.basePos.x,
            y: slot.basePos.y + 0.85,
            z: slot.basePos.z,
          }, { overrideColor: player.colorHex });
        } else if (isSelected && slot.animState === 'idle') {
          slot.animator.setAnimation('wave');
        }
      } else {
        if (slot.active) {
          slot.active = false;
          slot.playerId = null;
          slot.animState = 'leaving';
          slot.animStartMs = now;
          slot.selectRing.visible = false;
          slot.animator.setAnimation('jump');
        } else if (slot.animState !== 'leaving') {
          slot.root.visible = false;
        }
      }
    });
  }

  setAnimation(animation: CharacterAnimationId, oneShot = false): void {
    if (oneShot) {
      AnimationManager.triggerContextAnimation(this.animator, animation, { oneShot: true });
    } else {
      this.animator.setAnimation(animation);
    }
    if (animation === 'celebrate' || animation === 'win' || animation === 'use-item') {
      this.particles.emit('sparkle', { x: 0, y: 1.05, z: 0 }, { overrideColor: this.targetColor.getHex() });
    }
  }

  setHighlightColor(hex: string): void {
    this.targetColor.set(hex);
  }

  setWardrobeScarfColor(hex: string | null): void {
    this.character.setWardrobeScarfColor(hex);
  }

  setPlayerOutfit(cosmetics: PlayerCosmetics, accentHex: string): void {
    this.character.applyCosmetics(cosmetics, accentHex);
    this.particles.emit('sparkle', { x: 0, y: 1.0, z: 0 }, { overrideColor: accentHex, countScale: 0.75 });
  }

  updateSettings(settings: GameSettings): void {
    this.settings = { ...settings };
    this.applyPixelRatio();
    performanceManager.updateShadowLight(this.keyLight, this.settings.graphicsQuality);
    this.particles.setQuality(this.settings.graphicsQuality, this.settings.effectsQuality);
    this.controls.autoRotate =
      this.currentScreen !== 'player-setup' && !this.isSoftwareGl && this.settings.autoRotateStage;
  }

  resetCamera(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.computeCameraFraming(width, height, false);
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.currentScreen !== 'player-setup' || !this.onSelectLobbyPlayerCb) return;
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 7) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);

    const activeRoots = this.lobbySlots
      .filter((s) => s.active && s.root.visible)
      .map((s) => s.root);
    const hits = this.raycaster.intersectObjects(activeRoots, true);
    if (hits.length === 0) return;

    let obj: THREE.Object3D | null = hits[0].object;
    while (obj && obj.parent !== this.lobbyRoot) {
      obj = obj.parent;
    }
    const matchedSlot = this.lobbySlots.find((s) => s.root === obj);
    if (matchedSlot && matchedSlot.active) {
      matchedSlot.animator.setAnimation('celebrate');
      this.onSelectLobbyPlayerCb(matchedSlot.slotIndex);
    }
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.applyPixelRatio();
    this.computeCameraFraming(width, height, false);
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.stopLoop();
    this.onContextLostCb?.();
  };

  private handleContextRestored = (): void => {
    this.onContextRestoredCb?.();
    this.startLoop();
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

    this.animator.update(delta);
    this.onlineRoom.update(dt, now);
    this.env.update(elapsed, delta, this.targetColor);
    this.particles.update(dt);

    if (this.lobbyRoot.visible) {
      for (const slot of this.lobbySlots) {
        if (!slot.root.visible) continue;
        const isSelected = slot.slotIndex === this.selectedLobbyIndex && slot.active;
        const liftY = isSelected ? 0.14 : 0;
        const targetPos = new THREE.Vector3(
          slot.basePos.x,
          slot.basePos.y + liftY,
          slot.basePos.z,
        );

        if (slot.animState === 'joining') {
          const t = Math.min(1, (now - slot.animStartMs) / 480);
          const hop = Math.sin(t * Math.PI) * 0.95;
          const scale = THREE.MathUtils.lerp(0.25, 1, 1 - Math.pow(1 - t, 3));
          slot.root.position.set(targetPos.x, targetPos.y + hop, targetPos.z);
          slot.character.joints.root.scale.setScalar(0.84 * scale);
          if (t >= 1) {
            slot.animState = 'idle';
            slot.character.joints.root.scale.setScalar(0.84);
            slot.animator.setAnimation(isSelected ? 'wave' : 'idle');
          }
        } else if (slot.animState === 'leaving') {
          const t = Math.min(1, (now - slot.animStartMs) / 360);
          const hop = Math.sin(t * Math.PI * 0.85) * 0.75;
          const scale = THREE.MathUtils.lerp(1, 0.01, t);
          slot.root.position.set(targetPos.x, targetPos.y + hop, targetPos.z);
          slot.character.joints.root.scale.setScalar(0.84 * scale);
          if (t >= 1) {
            slot.animState = 'idle';
            slot.root.visible = false;
            slot.character.joints.root.scale.setScalar(0.84);
          }
        } else {
          slot.root.position.lerp(targetPos, 1 - Math.exp(-8 * dt));
        }

        if (slot.selectRing.visible) {
          slot.selectRing.scale.setScalar(1 + Math.sin(elapsed * 4.2) * 0.06);
        }

        slot.animator.update(dt);
      }
    }

    if (this.transitionActive && !this.userInteracting) {
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.desiredTarget.x, 6, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.desiredTarget.y, 6, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.desiredTarget.z, 6, dt);

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.desiredCamPos.x, 5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.desiredCamPos.y, 5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.desiredCamPos.z, 5, dt);

      if (
        this.camera.position.distanceToSquared(this.desiredCamPos) < 0.002 &&
        this.controls.target.distanceToSquared(this.desiredTarget) < 0.001
      ) {
        this.transitionActive = false;
      }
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

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.controls.dispose();
    this.character.dispose();
    this.lobbySlots.forEach((s) => s.character.dispose());
    this.onlineRoom.dispose();
    this.lobbyGeometries.forEach((g) => g.dispose());
    this.lobbyMaterials.forEach((m) => m.dispose());
    this.particles.dispose();
    this.env.dispose();
    if (this.scene.environment) {
      this.scene.environment.dispose();
    }
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
