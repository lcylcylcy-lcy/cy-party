import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createBoardEnvironment } from '../board/environment/BoardEnvironmentFactory';
import type { BoardEnvironmentHandles } from '../board/environment/types';
import { BoardMechanicsEngine } from '../board/mechanics/BoardMechanicsEngine';
import type { BoardDefinition } from '../board/types';
import type { GameSettings } from '../core/types';
import { performanceManager } from '../performance/PerformanceManager';

/**
 * Interactive 3D Board Preview Scene mounted during Board Selection.
 * Allows smooth OrbitControls inspection, camera presets, and live board switching.
 */
export class BoardPreviewScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private environment: BoardEnvironmentHandles | null = null;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;

  private isSoftwareGl: boolean;
  private settings: GameSettings;
  private currentBoardId = '';
  private frameId = 0;
  private lastTimeMs = 0;
  private startTimeMs = 0;
  private disposed = false;

  private desiredTarget = new THREE.Vector3(0, 1, 0);
  private desiredCamPos = new THREE.Vector3(0, 17.5, 21.5);
  private cameraTransitionUntilMs = 0;
  private userDragging = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(options: {
    container: HTMLElement;
    board: BoardDefinition;
    settings: GameSettings;
  }) {
    this.container = options.container;
    this.settings = { ...options.settings };
    this.isSoftwareGl = performanceManager.detectSoftwareWebGL();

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
    this.scene.fog = new THREE.FogExp2('#96D6FF', 0.008);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = envTarget.texture;
    // RoomEnvironment at full strength washes out the candy colors;
    // keep it as a soft fill so the sun/hemi lights shape the scene.
    this.scene.environmentIntensity = 0.55;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const aspect = width / height;
    const fov = aspect < 1 ? Math.min(68, 44 / Math.max(0.65, aspect)) : 44;
    this.camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, 160);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 36;
    this.controls.minPolarAngle = 0.22;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.12;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.65;
    this.controls.addEventListener('start', () => {
      this.userDragging = true;
      this.controls.autoRotate = false;
      this.cameraTransitionUntilMs = 0;
    });
    this.controls.addEventListener('end', () => {
      this.userDragging = false;
    });

    this.hemiLight = new THREE.HemisphereLight('#A8DCFF', '#FFE1BD', 0.92);
    this.hemiLight.position.set(0, 25, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#FFF5DF', 1.5);
    this.sunLight.position.set(14, 22, 16);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 55;
    this.sunLight.shadow.camera.left = -16;
    this.sunLight.shadow.camera.right = 16;
    this.sunLight.shadow.camera.top = 16;
    this.sunLight.shadow.camera.bottom = -16;
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.normalBias = 0.03;
    performanceManager.updateShadowLight(this.sunLight, this.settings.graphicsQuality);
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight('#FFE599', 0.56);
    this.rimLight.position.set(-14, 10, -14);
    this.scene.add(this.rimLight);

    this.switchBoard(options.board, true);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('resize', this.handleResize);

    this.startLoop();
  }

  switchBoard(board: BoardDefinition, snapCamera = false): void {
    if (this.disposed) return;
    if (this.currentBoardId === board.id && this.environment) return;
    this.currentBoardId = board.id;

    if (this.environment) {
      this.scene.remove(this.environment.group);
      this.environment.dispose();
      this.environment = null;
    }

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const env = createBoardEnvironment(board, maxAniso);
    const dynamic = BoardMechanicsEngine.computeRoundDynamicState({
      boardId: board.id,
      baseTiles: board.tiles,
      currentTiles: board.tiles,
      round: 1,
      activeChains: [],
    });
    env.refreshTileVisuals(dynamic.tiles, dynamic.blockedTileIds);
    env.setDynamicMechanicState?.(dynamic.blockedTileIds, 1);
    env.setRoundTheme(1, 10);

    const sky = env.getSkyLightingState(1, 10);
    this.scene.background = new THREE.Color(sky.backgroundHex);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(sky.fogHex);
      this.scene.fog.density = sky.fogDensity;
    }
    this.sunLight.color.set(sky.sunHex);
    this.hemiLight.color.set(sky.hemiHex);
    this.rimLight.color.set(sky.rimHex);

    this.scene.add(env.group);
    this.environment = env;

    const overview = env.getOverviewCamera();
    if (snapCamera) {
      this.controls.target.copy(overview.target);
      this.camera.position.copy(overview.position);
      this.desiredTarget.copy(overview.target);
      this.desiredCamPos.copy(overview.position);
      this.controls.update();
    } else {
      this.setCameraPreset(
        [overview.target.x, overview.target.y, overview.target.z],
        [overview.position.x, overview.position.y, overview.position.z],
      );
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  setCameraPreset(target: [number, number, number], position: [number, number, number]): void {
    this.desiredTarget.set(...target);
    this.desiredCamPos.set(...position);
    this.cameraTransitionUntilMs = performance.now() + 900;
    this.controls.autoRotate = false;
  }

  updateSettings(settings: GameSettings): void {
    this.settings = { ...settings };
    this.applyPixelRatio();
    performanceManager.updateShadowLight(this.sunLight, this.settings.graphicsQuality);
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
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    const now = performance.now();
    this.startTimeMs = now;
    this.lastTimeMs = now;
    this.tick();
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

    this.environment?.update(elapsed, dt);

    if (!this.userDragging && now < this.cameraTransitionUntilMs) {
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.desiredTarget.x, 5.5, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.desiredTarget.y, 5.5, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.desiredTarget.z, 5.5, dt);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.desiredCamPos.x, 5.0, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.desiredCamPos.y, 5.0, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.desiredCamPos.z, 5.0, dt);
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
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.environment?.dispose();
    this.environment = null;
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
