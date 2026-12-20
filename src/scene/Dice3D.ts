import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const MAX_VALUE = 10;

const FACE_COLORS = [
  '#FF2E54', // 1 - Coral Red
  '#1689FF', // 2 - Sky Blue
  '#FFB800', // 3 - Sunny Gold
  '#0AC470', // 4 - Mint Green
  '#7C3AED', // 5 - Berry Violet
  '#FF6A1A', // 6 - Tangerine
  '#EC4899', // 7 - Candy Pink
  '#00B8D9', // 8 - Turquoise
  '#65A30D', // 9 - Lime
  '#F59E0B', // 10 - Royal Amber
];

interface DieUnit {
  pivot: THREE.Group;
  body: THREE.Group;
  cubeMesh: THREE.Mesh;
  faceMaterials: THREE.MeshStandardMaterial[];
  ring: THREE.Mesh;
  startQuat: THREE.Quaternion;
  targetQuat: THREE.Quaternion;
  spinAxis: THREE.Vector3;
  spinSpeed: number;
  tumblePhase: number;
  spinCycleTimer: number;
  spinCycleOffset: number;
}

const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _viewQuat = new THREE.Quaternion();
const _extraQuat = new THREE.Quaternion();
const _axisVec = new THREE.Vector3();
const _worldDiePos = new THREE.Vector3();

function createDiceFaceTexture(value: number, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const accent = FACE_COLORS[(value - 1) % FACE_COLORS.length];

  if (ctx) {
    // Creamy glossy toy base
    ctx.fillStyle = '#FFFDF7';
    ctx.fillRect(0, 0, size, size);

    // Outer bevel frame
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(14, 14, size - 28, size - 28, 42);
    ctx.fill();

    // Inner bright recessed medallion
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(28, 28, size - 56, size - 56, 32);
    ctx.fill();

    // Soft tinted radial backdrop inside plaque
    const grad = ctx.createRadialGradient(size / 2, size / 2 - 14, 10, size / 2, size / 2, 92);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(1, `${accent}22`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(30, 30, size - 60, size - 60, 30);
    ctx.fill();

    // Four cute corner toy dots matching face color
    const dotPos = [
      [50, 50],
      [size - 50, 50],
      [50, size - 50],
      [size - 50, size - 50],
    ];
    ctx.fillStyle = accent;
    for (const [dx, dy] of dotPos) {
      ctx.beginPath();
      ctx.arc(dx, dy, 8.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp bold numeral with drop shadow + outline
    const label = String(value);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = label.length > 1 ? '900 108px "Nunito", "Noto Sans TC", sans-serif' : '900 132px "Nunito", "Noto Sans TC", sans-serif';

    ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
    ctx.fillText(label, size / 2 + 3, size / 2 + 10);

    ctx.lineWidth = 10;
    ctx.strokeStyle = '#172554';
    ctx.lineJoin = 'round';
    ctx.strokeText(label, size / 2, size / 2 + 4);

    ctx.fillStyle = accent;
    ctx.fillText(label, size / 2, size / 2 + 4);

    // Top-left specular highlight pill
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.ellipse(size / 2 - 36, 46, 26, 8, -0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export class Dice3D {
  readonly root = new THREE.Group();
  private units: DieUnit[] = [];
  private activeCount = 1;

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];
  private valueTextures: THREE.CanvasTexture[] = [];

  private mode: 'hidden' | 'ready' | 'spinning' | 'stopping' | 'revealed' = 'hidden';
  private stopStartMs = 0;
  private stopDurationMs = 740;
  private anchorPos = new THREE.Vector3();
  private camPos = new THREE.Vector3(0, 16.5, 20.5);
  private camUp = new THREE.Vector3(0, 1, 0);
  private targetValues: number[] = [1, 1];
  private onComplete?: () => void;

  constructor(maxAnisotropy = 2) {
    this.root.name = 'Dice3DRoot';
    this.root.visible = false;

    for (let v = 1; v <= MAX_VALUE; v++) {
      const tex = createDiceFaceTexture(v, maxAnisotropy);
      this.textures.push(tex);
      this.valueTextures.push(tex);
    }

    // Chunky, rounded-corner Dice Block (studs tucked cleanly on corners so numbers stay 100% clear)
    const cubeGeo = new RoundedBoxGeometry(0.96, 0.96, 0.96, 4, 0.16);
    const studGeo = new THREE.SphereGeometry(0.048, 8, 6);
    const ringGeo = new THREE.RingGeometry(0.66, 0.94, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.geometries.push(cubeGeo, studGeo, ringGeo);

    const goldAuraMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#FFD24D'),
      emissive: new THREE.Color('#F59E0B'),
      emissiveIntensity: 0.25,
      roughness: 0.18,
      metalness: 0.8,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#FFD43B'),
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.materials.push(goldAuraMat, ringMat);

    // RoundedBoxGeometry maps 6 face material groups: [+X, -X, +Y, -Y, +Z, -Z]
    const defaultFaceIndices = [1, 3, 5, 7, 9, 8]; // 0-indexed into valueTextures (2,4,6,8,10,9)

    for (let u = 0; u < 2; u++) {
      const pivot = new THREE.Group();
      const body = new THREE.Group();
      pivot.add(body);

      const faceMaterials = defaultFaceIndices.map((texIdx) => {
        const mat = new THREE.MeshStandardMaterial({
          map: this.valueTextures[texIdx],
          roughness: 0.2,
          metalness: 0.05,
        });
        this.materials.push(mat);
        return mat;
      });

      const cubeMesh = new THREE.Mesh(cubeGeo, faceMaterials);
      cubeMesh.castShadow = true;
      body.add(cubeMesh);

      [-0.415, 0.415].forEach((sx) => {
        [-0.415, 0.415].forEach((sy) => {
          [-0.415, 0.415].forEach((sz) => {
            const stud = new THREE.Mesh(studGeo, goldAuraMat);
            stud.position.set(sx, sy, sz);
            body.add(stud);
          });
        });
      });

      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = -0.66;
      pivot.add(ring);

      this.root.add(pivot);
      this.units.push({
        pivot,
        body,
        cubeMesh,
        faceMaterials,
        ring,
        startQuat: new THREE.Quaternion(),
        targetQuat: new THREE.Quaternion(),
        spinAxis: new THREE.Vector3(0.8, 1.0, 0.45).normalize(),
        spinSpeed: 8.8 + u * 1.3,
        tumblePhase: u * 1.4,
        spinCycleTimer: 0,
        spinCycleOffset: u * 3,
      });
    }
  }

  private applyTargetValueToFrontFace(unit: DieUnit, targetValue: number): void {
    const safeVal = Math.max(1, Math.min(MAX_VALUE, Math.round(targetValue)));
    // Group index 4 corresponds to +Z face
    const frontMat = unit.faceMaterials[4];
    frontMat.map = this.valueTextures[safeVal - 1];
    frontMat.needsUpdate = true;

    // Assign neighboring distinct numbers to the other 5 faces for visual variety
    const sideSlots = [0, 1, 2, 3, 5];
    sideSlots.forEach((matIdx, i) => {
      const otherVal = ((safeVal - 1 + i * 2 + 1) % MAX_VALUE);
      unit.faceMaterials[matIdx].map = this.valueTextures[otherVal];
      unit.faceMaterials[matIdx].needsUpdate = true;
    });
  }

  private layoutUnits(count: number): void {
    this.activeCount = Math.max(1, Math.min(2, count));
    if (this.activeCount === 1) {
      this.units[0].pivot.visible = true;
      this.units[0].pivot.position.set(0, 0, 0);
      this.units[1].pivot.visible = false;
    } else {
      this.units[0].pivot.visible = true;
      this.units[0].pivot.position.set(-0.96, 0, 0);
      this.units[1].pivot.visible = true;
      this.units[1].pivot.position.set(0.96, 0, 0);
    }
  }

  private alignRootYawToCamera(camPos: THREE.Vector3): void {
    const dx = camPos.x - this.anchorPos.x;
    const dz = camPos.z - this.anchorPos.z;
    this.root.rotation.y = Math.atan2(dx, dz);
  }

  private computeTargetBodyQuat(
    unit: DieUnit,
    camPos: THREE.Vector3,
    camUp: THREE.Vector3,
  ): THREE.Quaternion {
    unit.pivot.getWorldPosition(_worldDiePos);
    _dir.subVectors(camPos, _worldDiePos).normalize();
    _right.crossVectors(camUp, _dir).normalize();
    if (_right.lengthSq() < 0.001) _right.set(1, 0, 0);
    _up.crossVectors(_dir, _right).normalize();

    _mat.makeBasis(_right, _up, _dir);
    _viewQuat.setFromRotationMatrix(_mat);

    const rootWorldQuat = new THREE.Quaternion().setFromEuler(this.root.rotation);
    return rootWorldQuat.invert().multiply(_viewQuat);
  }

  showReady(anchorPos: THREE.Vector3, count: number, camPos: THREE.Vector3, camUp: THREE.Vector3): void {
    // Idempotent: repeated sync calls for the same die must not reset its
    // pose (that reads as a flash / double-stop on guest clients).
    if (this.root.visible && this.mode !== 'hidden' &&
        this.activeCount === Math.max(1, Math.min(2, count)) &&
        this.anchorPos.distanceToSquared(anchorPos) < 0.0001) {
      this.camPos.copy(camPos); this.camUp.copy(camUp); return;
    }
    this.anchorPos.copy(anchorPos);
    this.camPos.copy(camPos);
    this.camUp.copy(camUp);
    this.root.position.set(anchorPos.x, anchorPos.y + 2.25, anchorPos.z);
    this.alignRootYawToCamera(camPos);
    this.root.scale.setScalar(1.04);
    this.root.visible = true;
    this.layoutUnits(count);
    this.mode = 'ready';

    this.units.forEach((u, i) => {
      u.ring.visible = false;
      u.body.rotation.set(0.24, i * 0.65, 0.12);
    });
  }

  startSpinning(): void {
    if (!this.root.visible || this.mode === 'spinning') return;
    this.mode = 'spinning';
    this.units.forEach((u, i) => {
      u.spinAxis.set(0.82 + i * 0.22, 1.0, 0.42 - i * 0.18).normalize();
      u.spinSpeed = 9.4 + i * 1.1;
      u.ring.visible = false;
      u.spinCycleTimer = 0;
    });
  }

  stopAndReveal(
    values: number[],
    camPos: THREE.Vector3,
    camUp: THREE.Vector3,
    onComplete?: () => void,
    durationMs = 740,
  ): void {
    if ((this.mode === 'stopping' || this.mode === 'revealed') &&
        this.targetValues[0] === (values[0] ?? 1) &&
        (values.length < 2 || this.targetValues[1] === values[1])) {
      if (this.mode === 'revealed') onComplete?.();
      return;
    }
    this.camPos.copy(camPos);
    this.camUp.copy(camUp);
    this.targetValues = [
      values[0] ?? 1,
      values[1] ?? values[0] ?? 1,
    ];
    this.onComplete = onComplete;
    this.stopStartMs = performance.now();
    this.stopDurationMs = durationMs;
    this.mode = 'stopping';

    this.root.updateMatrixWorld(true);
    for (let i = 0; i < this.activeCount; i++) {
      const u = this.units[i];
      this.applyTargetValueToFrontFace(u, this.targetValues[i]);
      u.startQuat.copy(u.body.quaternion);
      u.targetQuat.copy(this.computeTargetBodyQuat(u, camPos, camUp));
      u.ring.visible = false;
    }
  }

  rollImmediate(
    anchorPos: THREE.Vector3,
    values: number[],
    camPos: THREE.Vector3,
    camUp: THREE.Vector3,
    onComplete?: () => void,
  ): void {
    this.mode = 'hidden'; this.root.visible = false;
    this.showReady(anchorPos, values.length, camPos, camUp);
    this.stopAndReveal(values, camPos, camUp, onComplete, 840);
  }

  updateCameraReference(camPos: THREE.Vector3, camUp: THREE.Vector3): void {
    this.camPos.copy(camPos);
    this.camUp.copy(camUp);
  }

  hide(): void {
    this.mode = 'hidden';
    this.root.visible = false;
    this.onComplete = undefined;
  }

  update(delta: number): void {
    if (!this.root.visible || this.mode === 'hidden') return;
    const now = performance.now();

    if (this.mode === 'ready') {
      this.alignRootYawToCamera(this.camPos);
      this.root.position.y = this.anchorPos.y + 2.25 + Math.sin(now * 0.004) * 0.1;
      for (let i = 0; i < this.activeCount; i++) {
        this.units[i].body.rotation.y += delta * 1.15;
        this.units[i].pivot.position.y = Math.sin(now * 0.004 + i) * 0.05;
      }
      return;
    }

    if (this.mode === 'spinning') {
      this.alignRootYawToCamera(this.camPos);
      const hop = Math.abs(Math.sin(now * 0.0085)) * 0.4;
      this.root.position.y = this.anchorPos.y + 2.28 + hop;
      for (let i = 0; i < this.activeCount; i++) {
        const u = this.units[i];
        _axisVec.copy(u.spinAxis);
        _extraQuat.setFromAxisAngle(_axisVec, u.spinSpeed * delta);
        u.body.quaternion.premultiply(_extraQuat).normalize();
        u.pivot.position.y = Math.sin(now * 0.011 + u.tumblePhase) * 0.11;

        // Playful cycling face numbers while spinning
        u.spinCycleTimer += delta;
        if (u.spinCycleTimer > 0.13) {
          u.spinCycleTimer = 0;
          u.spinCycleOffset = (u.spinCycleOffset + 1) % MAX_VALUE;
          for (let f = 0; f < 6; f++) {
            u.faceMaterials[f].map = this.valueTextures[(u.spinCycleOffset + f * 2) % MAX_VALUE];
            u.faceMaterials[f].needsUpdate = true;
          }
        }
      }
      return;
    }

    if (this.mode === 'stopping') {
      const t = Math.min(1, (now - this.stopStartMs) / this.stopDurationMs);
      const ease = 1 - Math.pow(1 - t, 3);
      const bounce = Math.sin(t * Math.PI) * 0.72;
      this.root.position.set(this.anchorPos.x, this.anchorPos.y + 2.28 + bounce, this.anchorPos.z);

      const remainingSpinAngle = (1 - ease) * Math.PI * 2 * 1.75;
      // The camera may still be travelling (AI turns especially): recompute
      // the upright facing target from the CURRENT camera every frame, or
      // the die lands slanted relative to the final view.
      this.alignRootYawToCamera(this.camPos);
      this.root.updateMatrixWorld(true);
      for (let i = 0; i < this.activeCount; i++) {
        const u = this.units[i];
        u.targetQuat.copy(this.computeTargetBodyQuat(u, this.camPos, this.camUp));
        u.body.quaternion.slerpQuaternions(u.startQuat, u.targetQuat, ease);
        if (remainingSpinAngle > 0.001) {
          _extraQuat.setFromAxisAngle(u.spinAxis, remainingSpinAngle);
          u.body.quaternion.multiply(_extraQuat).normalize();
        }
        u.pivot.position.y = 0;
      }

      const scalePop = t > 0.85 ? 1.04 + Math.sin(((t - 0.85) / 0.15) * Math.PI) * 0.22 : 1.04;
      this.root.scale.setScalar(scalePop);

      if (t >= 1) {
        this.mode = 'revealed';
        this.root.scale.setScalar(1.1);
        this.root.position.set(this.anchorPos.x, this.anchorPos.y + 2.28, this.anchorPos.z);
        for (let i = 0; i < this.activeCount; i++) {
          const u = this.units[i];
          u.body.quaternion.copy(u.targetQuat);
          u.ring.visible = true;
          (u.ring.material as THREE.MeshBasicMaterial).opacity = 0.78;
        }
        const cb = this.onComplete;
        this.onComplete = undefined;
        cb?.();
      }
      return;
    }

    if (this.mode === 'revealed') {
      this.root.position.y = this.anchorPos.y + 2.28 + Math.sin(now * 0.005) * 0.05;
      // Stay square-on upright to the camera even while it keeps moving.
      this.alignRootYawToCamera(this.camPos);
      this.root.updateMatrixWorld(true);
      for (let i = 0; i < this.activeCount; i++) {
        const u = this.units[i];
        u.targetQuat.copy(this.computeTargetBodyQuat(u, this.camPos, this.camUp));
        u.body.quaternion.copy(u.targetQuat);
        const ringMat = u.ring.material as THREE.MeshBasicMaterial;
        ringMat.opacity = 0.45 + Math.sin(now * 0.008) * 0.22;
        u.ring.scale.setScalar(1 + Math.sin(now * 0.006) * 0.08);
      }
    }
  }

  dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
  }
}
