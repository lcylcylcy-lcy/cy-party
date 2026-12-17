import * as THREE from 'three';
import { normalizeQualityTier, type QualityTier } from '../settings/GraphicsSettings';

export interface QualityBudget {
  tier: QualityTier;
  maxPixelRatio: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  particleDensity: number;
  maxActiveParticles: number;
  antialias: boolean;
  toneMappingExposure: number;
}

class PerformanceManagerImpl {
  private cachedSoftwareGl: boolean | null = null;

  detectSoftwareWebGL(): boolean {
    if (this.cachedSoftwareGl !== null) return this.cachedSoftwareGl;
    if (typeof document === 'undefined') {
      this.cachedSoftwareGl = true;
      return true;
    }
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) {
        this.cachedSoftwareGl = true;
        return true;
      }
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) ?? '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      this.cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      return this.cachedSoftwareGl;
    } catch {
      this.cachedSoftwareGl = true;
      return true;
    }
  }

  isMobileViewport(): boolean {
    if (typeof window === 'undefined') return false;
    return window.innerWidth <= 900 || 'ontouchstart' in window;
  }

  getQualityBudget(
    rawTier: string | undefined,
    rawEffectsTier?: string | undefined,
  ): QualityBudget {
    const tier = normalizeQualityTier(rawTier, 'high');
    const effectsTier = normalizeQualityTier(rawEffectsTier, tier);
    const isSoft = this.detectSoftwareWebGL();
    const isMobile = this.isMobileViewport();

    const particleDensity =
      effectsTier === 'low' ? 0.4 : effectsTier === 'medium' ? 0.72 : 1.0;
    const maxActiveParticles =
      effectsTier === 'low' ? 56 : effectsTier === 'medium' ? 110 : 180;

    if (isSoft) {
      return {
        tier,
        maxPixelRatio: 1,
        shadowsEnabled: false,
        shadowMapSize: 512,
        particleDensity: Math.min(particleDensity, 0.7),
        maxActiveParticles: Math.min(maxActiveParticles, 96),
        antialias: false,
        toneMappingExposure: 1.04,
      };
    }

    switch (tier) {
      case 'low':
        return {
          tier,
          maxPixelRatio: 1.0,
          shadowsEnabled: false,
          shadowMapSize: 512,
          particleDensity,
          maxActiveParticles,
          antialias: false,
          toneMappingExposure: 1.04,
        };
      case 'medium':
        return {
          tier,
          maxPixelRatio: isMobile ? 1.35 : 1.5,
          shadowsEnabled: true,
          shadowMapSize: 1024,
          particleDensity,
          maxActiveParticles,
          antialias: true,
          toneMappingExposure: 1.04,
        };
      case 'high':
      default:
        return {
          tier: 'high',
          maxPixelRatio: isMobile ? 1.75 : 2.0,
          shadowsEnabled: true,
          shadowMapSize: isMobile ? 1024 : 2048,
          particleDensity,
          maxActiveParticles,
          antialias: true,
          toneMappingExposure: 1.04,
        };
    }
  }

  configureRenderer(
    renderer: THREE.WebGLRenderer,
    rawTier: string | undefined,
    width: number,
    height: number,
  ): QualityBudget {
    const budget = this.getQualityBudget(rawTier);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = budget.toneMappingExposure;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, budget.maxPixelRatio));
    renderer.shadowMap.enabled = budget.shadowsEnabled;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(Math.max(1, width), Math.max(1, height));
    return budget;
  }

  updateShadowLight(
    light: THREE.DirectionalLight | null,
    rawTier: string | undefined,
  ): void {
    if (!light) return;
    const budget = this.getQualityBudget(rawTier);
    light.castShadow = budget.shadowsEnabled;
    if (
      light.shadow.mapSize.width !== budget.shadowMapSize ||
      light.shadow.mapSize.height !== budget.shadowMapSize
    ) {
      light.shadow.mapSize.set(budget.shadowMapSize, budget.shadowMapSize);
      if (light.shadow.map) {
        light.shadow.map.dispose();
        light.shadow.map = null;
      }
    }
  }
}

export const performanceManager = new PerformanceManagerImpl();
