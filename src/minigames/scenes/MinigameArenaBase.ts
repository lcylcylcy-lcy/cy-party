import * as THREE from 'three';
import { teamColorHex } from '../core/teamMode';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CharacterAnimator } from '../../character/animation/CharacterAnimator';
import { createCharacterModel } from '../../character/model/CharacterModel';
import type { CharacterModelInstance } from '../../character/model/types';
import type { CharacterAnimationId, GameSettings } from '../../core/types';
import { performanceManager } from '../../performance/PerformanceManager';
import type { EffectId } from '../../visual/EffectRegistry';
import { ParticleManager } from '../../visual/ParticleManager';
import type { MinigameParticipant } from '../core/types';
import { withSimRandom } from '../../online/Lockstep';

export interface MinigameActor {
  participant: MinigameParticipant;
  group: THREE.Group;
  model: CharacterModelInstance;
  animator: CharacterAnimator;
  ringMesh: THREE.Mesh;
  headingYaw: number;
  vx: number;
  vz: number;
  yOffset: number;
  vy: number;
  grounded: boolean;
  eliminated: boolean;
  stunTimer: number;
  boostTimer: number;
}

export function detectMinigameSoftwareWebGL(): boolean {
  return performanceManager.detectSoftwareWebGL();
}

export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

/** playerId -> [x, y, z, headingYaw], rounded for the wire. */
export type ActorSnapshot = Record<string, [number, number, number, number]>;

export class MinigameArenaBase {
  /** The one live minigame arena (App reads/applies online snapshots). */
  static active: MinigameArenaBase | null = null;

  readonly container: HTMLElement;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly isSoftwareGl: boolean;
  readonly actors: MinigameActor[] = [];

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];
  private particleManager: ParticleManager;
  private sunLight: THREE.DirectionalLight;
  private resizeObserver: ResizeObserver;
  private frameId = 0;
  private lastTimeMs = 0;
  private startTimeMs = 0;
  private disposed = false;
  private onUpdateFn?: (elapsed: number, dt: number) => void;
  /** Optional split-screen renderer (per-lane cameras); replaces the single render. */
  customRender: (() => void) | null = null;

  constructor(options: {
    container: HTMLElement;
    settings: GameSettings;
    skyTop?: string;
    skyBottom?: string;
    fogColor?: string;
    fov?: number;
  }) {
    this.container = options.container;
    this.isSoftwareGl = performanceManager.detectSoftwareWebGL();

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const budget = performanceManager.getQualityBudget(
      options.settings.graphicsQuality,
      options.settings.effectsQuality,
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: budget.antialias,
      powerPreference: 'high-performance',
    });
    performanceManager.configureRenderer(
      this.renderer,
      options.settings.graphicsQuality,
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
    this.scene.background = new THREE.Color(options.skyTop ?? '#5CC3FF');
    this.scene.fog = new THREE.FogExp2(options.fogColor ?? '#9CD9FF', 0.011);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
    // RoomEnvironment at full strength washes out the candy colors;
    // keep it as a soft fill so the sun/hemi lights shape the scene.
    this.scene.environmentIntensity = 0.55;
    roomEnv.dispose();
    pmrem.dispose();

    const aspect = width / height;
    const baseFov = options.fov ?? 45;
    const fov = aspect < 1 ? Math.min(68, baseFov / Math.max(0.66, aspect)) : baseFov;
    this.camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, 140);
    this.camera.position.set(0, 10, 13);
    this.camera.lookAt(0, 0.5, 0);

    // Candy Sky Dome
    const skyGeo = new THREE.SphereGeometry(65, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(options.skyTop ?? '#2D8CFF') },
        bottomColor: { value: new THREE.Color(options.skyBottom ?? '#FFF3D1') },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vPos;
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        void main() {
          float h = smoothstep(-0.08, 0.65, normalize(vPos).y);
          gl_FragColor = vec4(mix(bottomColor, topColor, h), 1.0);
        }
      `,
    });
    this.trackGeometry(skyGeo);
    this.trackMaterial(skyMat);
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Studio 3-point lighting matching Sunny Candy Island
    const hemi = new THREE.HemisphereLight('#BCE6FF', '#FFE2BD', 0.92);
    hemi.position.set(0, 22, 0);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#FFF6E3', 1.48);
    sun.position.set(10, 18, 12);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 42;
    sun.shadow.camera.left = -12;
    sun.shadow.camera.right = 12;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    this.sunLight = sun;
    performanceManager.updateShadowLight(sun, options.settings.graphicsQuality);
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight('#FFE48F', 0.55);
    rim.position.set(-10, 9, -11);
    this.scene.add(rim);

    this.particleManager = new ParticleManager(
      this.scene,
      options.settings.graphicsQuality,
      options.settings.effectsQuality,
    );

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('resize', this.handleResize);
  }

  trackGeometry<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.push(geo);
    return geo;
  }

  trackMaterial<T extends THREE.Material>(mat: T): T {
    this.materials.push(mat);
    return mat;
  }

  trackTexture<T extends THREE.Texture>(tex: T): T {
    this.textures.push(tex);
    return tex;
  }

  spawnActors(
    participants: MinigameParticipant[],
    spawnPositions: [number, number, number][],
    actorScale = 0.92,
  ): MinigameActor[] {
    const ringGeo = this.trackGeometry(new THREE.RingGeometry(0.42, 0.56, 24));
    ringGeo.rotateX(-Math.PI / 2);

    participants.forEach((participant, idx) => {
      const group = new THREE.Group();
      group.scale.setScalar(actorScale);
      const pos = spawnPositions[idx] ?? [0, 0, 0];
      group.position.set(pos[0], pos[1], pos[2]);

      const model = createCharacterModel();
      model.applyCosmetics(participant.cosmeticIds, participant.colorHex);
      group.add(model.joints.root);

      const ringMat = this.trackMaterial(
        new THREE.MeshBasicMaterial({
          // 團隊戰光圈改隊伍色（紅/藍，王者金色），一眼分得出隊友敵人。
          color: new THREE.Color(teamColorHex(participant) ?? participant.colorHex),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
        }),
      );
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      if (participant.isSolo) ringMesh.scale.setScalar(1.45);
      ringMesh.position.y = 0.02;
      group.add(ringMesh);

      this.scene.add(group);
      this.actors.push({
        participant,
        group,
        model,
        animator: new CharacterAnimator(model.joints),
        ringMesh,
        headingYaw: 0,
        vx: 0,
        vz: 0,
        yOffset: 0,
        vy: 0,
        grounded: true,
        eliminated: false,
        stunTimer: 0,
        boostTimer: 0,
      });
    });

    return this.actors;
  }

  setActorAnimation(actor: MinigameActor, anim: CharacterAnimationId): void {
    actor.animator.setAnimation(anim);
  }

  spawnBurst(origin: THREE.Vector3, colorHex: string, count = 10): void {
    this.particleManager.spawnBurst(origin, colorHex, count);
  }

  emitEffect(effectId: EffectId, origin: THREE.Vector3, overrideColor?: string): void {
    this.particleManager.emit(effectId, origin, { overrideColor });
  }

  updateSettings(settings: GameSettings): void {
    const budget = performanceManager.getQualityBudget(
      settings.graphicsQuality,
      settings.effectsQuality,
    );
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, budget.maxPixelRatio));
    this.renderer.shadowMap.enabled = budget.shadowsEnabled;
    performanceManager.updateShadowLight(this.sunLight, settings.graphicsQuality);
    this.particleManager.setQuality(settings.graphicsQuality, settings.effectsQuality);
  }

  /** Host: authoritative actor positions for guests to interpolate toward. */
  snapshotActors(): ActorSnapshot {
    const out: ActorSnapshot = {};
    for (const a of this.actors) {
      const p = a.group.position;
      out[a.participant.playerId] = [
        Math.round(p.x * 100) / 100,
        Math.round(p.y * 100) / 100,
        Math.round(p.z * 100) / 100,
        Math.round(a.headingYaw * 100) / 100,
      ];
    }
    return out;
  }

  /**
   * Guest: ease remote actors toward the host's (interpolated) positions.
   * The local player is never corrected — local prediction stays instant.
   * Far-off actors (teleport/respawn/diverged sim) snap instead of sliding.
   */
  applyRemoteSnapshot(snapshot: ActorSnapshot, localPlayerId: string | null, blend: number): void {
    for (const a of this.actors) {
      if (a.participant.playerId === localPlayerId) continue;
      const target = snapshot[a.participant.playerId];
      if (!target) continue;
      const p = a.group.position;
      const dx = target[0] - p.x;
      const dy = target[1] - p.y;
      const dz = target[2] - p.z;
      if (dx * dx + dz * dz > 9) {
        p.set(target[0], target[1], target[2]);
      } else {
        p.x += dx * blend;
        p.y += dy * blend;
        p.z += dz * blend;
      }
      a.headingYaw = target[3];
    }
  }

  startLoop(onUpdate: (elapsed: number, dt: number) => void): void {
    MinigameArenaBase.active = this;
    this.onUpdateFn = onUpdate;
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    const now = performance.now();
    this.startTimeMs = now;
    this.lastTimeMs = now;
    this.tick();
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? Math.min(68, 45 / Math.max(0.66, aspect)) : 45;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.customRender) this.customRender();
    else this.renderer.render(this.scene, this.camera);
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 90);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 90);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private simAccumulator = 0;
  private simElapsed = 0;

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    // Fixed 60Hz simulation step: every device advances the world in
    // identical increments regardless of display refresh rate, so online
    // simulations stay in lockstep (same inputs => same world/effects).
    const frameDt = Math.min(0.1, Math.max(0, (now - this.lastTimeMs) / 1000));
    this.lastTimeMs = now;
    this.simAccumulator += frameDt;
    const STEP = 1 / 60;
    let steps = 0;
    withSimRandom(() => {
      while (this.simAccumulator >= STEP && steps < 6) {
        this.simAccumulator -= STEP;
        this.simElapsed += STEP;
        steps += 1;
        this.onUpdateFn?.(this.simElapsed, STEP);
        for (let i = 0; i < this.actors.length; i++) {
          const a = this.actors[i];
          a.group.rotation.y = dampAngle(a.group.rotation.y, a.headingYaw, 14, STEP);
          a.animator.update(STEP);
        }
        this.particleManager.update(STEP);
      }
    });
    if (steps >= 6) this.simAccumulator = 0; // slow device: drop backlog, don't spiral

    if (this.customRender) this.customRender();
    else this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  dispose(): void {
    if (MinigameArenaBase.active === this) MinigameArenaBase.active = null;
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver.disconnect();

    this.particleManager.dispose();
    for (const a of this.actors) {
      a.model.dispose();
    }
    this.actors.length = 0;
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    if (this.scene.environment) {
      this.scene.environment.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
