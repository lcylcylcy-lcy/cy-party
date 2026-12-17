import * as THREE from 'three';
import { performanceManager } from '../performance/PerformanceManager';
import type { QualityTier } from '../settings/GraphicsSettings';
import { EFFECT_REGISTRY, type EffectId } from './EffectRegistry';

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  spin: number;
  gravity: number;
  age: number;
  life: number;
  baseScale: number;
  flattenY: boolean;
  color: THREE.Color;
}

const MAX_POOL_CAPACITY = 200;

export class ParticleManager {
  private scene: THREE.Scene;
  private geometry: THREE.BufferGeometry;
  private material: THREE.MeshBasicMaterial;
  private mesh: THREE.InstancedMesh;
  private pool: PooledParticle[] = [];
  private cursor = 0;
  private effectsTier: QualityTier = 'high';
  private graphicsTier: QualityTier = 'high';
  private dummy = new THREE.Object3D();
  private disposed = false;

  constructor(
    scene: THREE.Scene,
    graphicsTier: QualityTier = 'high',
    effectsTier: QualityTier = 'high',
  ) {
    this.scene = scene;
    this.graphicsTier = graphicsTier;
    this.effectsTier = effectsTier;

    this.geometry = new THREE.OctahedronGeometry(0.14, 0);
    this.material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
    });
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, MAX_POOL_CAPACITY);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;

    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < MAX_POOL_CAPACITY; i++) {
      this.pool.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        spin: 6,
        gravity: 9.8,
        age: 0,
        life: 0.5,
        baseScale: 1,
        flattenY: false,
        color: new THREE.Color(0xffffff),
      });
      this.mesh.setColorAt(i, white);
    }
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }

    this.scene.add(this.mesh);
  }

  setQuality(graphicsTier: QualityTier, effectsTier: QualityTier): void {
    this.graphicsTier = graphicsTier;
    this.effectsTier = effectsTier;
  }

  getActiveCount(): number {
    let count = 0;
    for (let i = 0; i < this.pool.length; i++) {
      if (this.pool[i].active) count++;
    }
    return count;
  }

  emit(
    effectId: EffectId,
    origin: THREE.Vector3 | { x: number; y: number; z: number },
    options?: { overrideColor?: number | string; countScale?: number },
  ): void {
    if (this.disposed) return;
    const preset = EFFECT_REGISTRY[effectId] ?? EFFECT_REGISTRY.sparkle;
    const budget = performanceManager.getQualityBudget(this.graphicsTier, this.effectsTier);
    const desiredCount = Math.max(
      1,
      Math.round(preset.count * budget.particleDensity * (options?.countScale ?? 1)),
    );

    const allowedCap = Math.min(MAX_POOL_CAPACITY, budget.maxActiveParticles);
    const overrideColor =
      options?.overrideColor !== undefined ? new THREE.Color(options.overrideColor) : null;

    let activeCount = this.getActiveCount();
    for (let n = 0; n < desiredCount; n++) {
      if (activeCount >= allowedCap) {
        // Recycle oldest slots only within the allowed cap
        this.cursor = (this.cursor + 1) % allowedCap;
      } else {
        let found = -1;
        for (let step = 0; step < allowedCap; step++) {
          const idx = (this.cursor + step) % allowedCap;
          if (!this.pool[idx].active) {
            found = idx;
            this.cursor = (idx + 1) % allowedCap;
            break;
          }
        }
        if (found === -1) break;
        this.cursor = (found + 1) % allowedCap;
        activeCount++;
        const p = this.pool[found];
        this.populateParticle(p, preset, origin, overrideColor, n);
        continue;
      }

      const p = this.pool[this.cursor];
      this.populateParticle(p, preset, origin, overrideColor, n);
    }
  }

  spawnBurst(
    origin: THREE.Vector3 | { x: number; y: number; z: number },
    colorHex: number | string,
    count = 14,
  ): void {
    this.emit('mg-score', origin, {
      overrideColor: colorHex,
      countScale: count / 14,
    });
  }

  update(delta: number): void {
    if (this.disposed) return;
    const dt = Math.min(Math.max(delta, 0), 0.05);

    let visibleCount = 0;
    let colorsDirty = false;

    for (let i = 0; i < MAX_POOL_CAPACITY; i++) {
      const p = this.pool[i];
      if (!p.active) continue;

      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }

      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= Math.max(0, 1 - dt * 1.4);
      p.vz *= Math.max(0, 1 - dt * 1.4);

      p.rx += p.spin * dt;
      p.ry += p.spin * 0.8 * dt;
      p.rz += p.spin * 0.6 * dt;

      const t = p.age / p.life;
      const envelope = t < 0.18 ? t / 0.18 : 1 - (t - 0.18) / 0.82;
      const scale = Math.max(0.01, p.baseScale * envelope);

      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.rx, p.ry, p.rz);
      this.dummy.scale.set(
        scale,
        p.flattenY ? scale * 0.35 : scale,
        p.flattenY ? scale * 1.3 : scale,
      );
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(visibleCount, this.dummy.matrix);
      this.mesh.setColorAt(visibleCount, p.color);
      visibleCount++;
      colorsDirty = true;
    }

    this.mesh.count = visibleCount;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (colorsDirty && this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  clear(): void {
    for (let i = 0; i < this.pool.length; i++) {
      this.pool[i].active = false;
    }
    this.mesh.count = 0;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clear();
    this.scene.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
  }

  private populateParticle(
    p: PooledParticle,
    preset: (typeof EFFECT_REGISTRY)[EffectId],
    origin: { x: number; y: number; z: number },
    overrideColor: THREE.Color | null,
    index: number,
  ): void {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI;
    const speed =
      preset.speedMin + Math.random() * (preset.speedMax - preset.speedMin);
    const radial = Math.random() * preset.spreadRadius;

    p.active = true;
    p.x = origin.x + Math.cos(theta) * radial;
    p.y = origin.y + (Math.random() - 0.3) * 0.35;
    p.z = origin.z + Math.sin(theta) * radial;

    p.vx = Math.cos(theta) * Math.sin(phi) * speed;
    p.vy = Math.abs(Math.cos(phi)) * speed * 0.65 + preset.upwardBias * (0.6 + Math.random() * 0.6);
    p.vz = Math.sin(theta) * Math.sin(phi) * speed;

    p.rx = Math.random() * Math.PI;
    p.ry = Math.random() * Math.PI;
    p.rz = Math.random() * Math.PI;
    p.spin = preset.spinSpeed * (0.65 + Math.random() * 0.7);
    p.gravity = preset.gravity;
    p.age = 0;
    p.life =
      preset.lifetimeMin + Math.random() * (preset.lifetimeMax - preset.lifetimeMin);
    p.baseScale =
      preset.sizeMin + Math.random() * (preset.sizeMax - preset.sizeMin);
    p.flattenY = Boolean(preset.flattenY);

    if (overrideColor) {
      p.color.copy(overrideColor);
      if (index % 3 === 1) p.color.offsetHSL(0, 0, 0.12);
    } else {
      const hex = preset.colors[index % preset.colors.length];
      p.color.setHex(hex);
    }
  }
}
