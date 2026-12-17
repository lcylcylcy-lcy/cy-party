import * as THREE from 'three';
import type { MinigameArenaBase } from './MinigameArenaBase';

/**
 * DecorKit — shared low-poly prop builders for minigame scenes.
 * All geometry/materials are registered with the arena for disposal.
 * Materials are cached per-arena by color+roughness to keep draw calls low.
 */

const matCache = new WeakMap<MinigameArenaBase, Map<string, THREE.MeshStandardMaterial>>();

export function mat(
  arena: MinigameArenaBase,
  color: string,
  roughness = 0.6,
  extra?: Partial<THREE.MeshStandardMaterialParameters>,
): THREE.MeshStandardMaterial {
  let cache = matCache.get(arena);
  if (!cache) {
    cache = new Map();
    matCache.set(arena, cache);
  }
  const key = `${color}|${roughness}|${extra?.emissive ?? ''}|${extra?.metalness ?? 0}|${extra?.transparent ? extra.opacity : ''}`;
  let m = cache.get(key);
  if (!m) {
    m = arena.trackMaterial(
      new THREE.MeshStandardMaterial({ color, roughness, ...extra }),
    );
    cache.set(key, m);
  }
  return m;
}

function mesh(
  arena: MinigameArenaBase,
  geo: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  shadow = true,
): THREE.Mesh {
  const m = new THREE.Mesh(arena.trackGeometry(geo), material);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

export const box = (
  arena: MinigameArenaBase,
  w: number, h: number, d: number,
  color: string, x = 0, y = 0, z = 0, roughness = 0.6,
) => mesh(arena, new THREE.BoxGeometry(w, h, d), mat(arena, color, roughness), x, y, z);

export const cyl = (
  arena: MinigameArenaBase,
  rTop: number, rBottom: number, h: number,
  color: string, x = 0, y = 0, z = 0, seg = 14, roughness = 0.6,
) => mesh(arena, new THREE.CylinderGeometry(rTop, rBottom, h, seg), mat(arena, color, roughness), x, y, z);

export const sphere = (
  arena: MinigameArenaBase,
  r: number, color: string, x = 0, y = 0, z = 0, roughness = 0.55,
) => mesh(arena, new THREE.SphereGeometry(r, 14, 11), mat(arena, color, roughness), x, y, z);

export const cone = (
  arena: MinigameArenaBase,
  r: number, h: number, color: string, x = 0, y = 0, z = 0, seg = 14,
) => mesh(arena, new THREE.ConeGeometry(r, h, seg), mat(arena, color, 0.6), x, y, z);

export const torus = (
  arena: MinigameArenaBase,
  r: number, tube: number, color: string, x = 0, y = 0, z = 0,
) => mesh(arena, new THREE.TorusGeometry(r, tube, 10, 22), mat(arena, color, 0.5), x, y, z);

/** Puffy cloud made of 3 flattened spheres. */
export function cloud(arena: MinigameArenaBase, x: number, y: number, z: number, s = 1): THREE.Group {
  const g = new THREE.Group();
  const white = mat(arena, '#FFFFFF', 0.9);
  const parts: [number, number, number, number][] = [
    [0, 0, 0, 0.85], [-0.75, -0.12, 0.1, 0.6], [0.75, -0.1, -0.05, 0.65], [0.15, 0.3, 0, 0.6],
  ];
  for (const [px, py, pz, r] of parts) {
    const m = mesh(arena, new THREE.SphereGeometry(r, 12, 9), white, px, py, pz, false);
    m.scale.y = 0.62;
    m.receiveShadow = false;
    g.add(m);
  }
  g.position.set(x, y, z);
  g.scale.setScalar(s);
  return g;
}

/** Ring of clouds around the arena at sky height. */
export function cloudRing(arena: MinigameArenaBase, radius = 17, count = 7, height = 8.5): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (i % 2) * 0.35;
    g.add(cloud(arena, Math.cos(a) * radius, height + (i % 3) * 1.1, Math.sin(a) * radius - 3, 1.15 + (i % 3) * 0.3));
  }
  return g;
}

/** Candy tree: trunk + 2-3 foliage spheres (or cone for pine). */
export function tree(
  arena: MinigameArenaBase, x: number, z: number,
  foliage = '#3DBE6C', s = 1, pine = false,
): THREE.Group {
  const g = new THREE.Group();
  g.add(cyl(arena, 0.14, 0.2, 0.9, '#8A5A33', 0, 0.45, 0, 8));
  if (pine) {
    g.add(cone(arena, 0.85, 1.7, foliage, 0, 1.65, 0, 10));
    g.add(cone(arena, 0.6, 1.3, foliage, 0, 2.5, 0, 10));
    g.add(sphere(arena, 0.16, '#FFD21F', 0, 3.25, 0));
  } else {
    g.add(sphere(arena, 0.85, foliage, 0, 1.7, 0));
    g.add(sphere(arena, 0.58, foliage, -0.55, 1.25, 0.15));
    g.add(sphere(arena, 0.58, foliage, 0.55, 1.3, -0.1));
    // fruit dots
    g.add(sphere(arena, 0.11, '#FF4D6D', 0.5, 1.95, 0.55));
    g.add(sphere(arena, 0.11, '#FF4D6D', -0.6, 1.6, 0.5));
    g.add(sphere(arena, 0.11, '#FFD21F', 0.05, 2.35, 0.45));
  }
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  return g;
}

/** Lollipop candy: striped disc on a stick. */
export function lollipop(arena: MinigameArenaBase, x: number, z: number, color = '#FF4D8D', s = 1): THREE.Group {
  const g = new THREE.Group();
  g.add(cyl(arena, 0.06, 0.06, 1.7, '#FFFFFF', 0, 0.85, 0, 8));
  const disc = cyl(arena, 0.55, 0.55, 0.16, color, 0, 2.05, 0, 20);
  disc.rotation.x = Math.PI / 2;
  g.add(disc);
  const inner = cyl(arena, 0.34, 0.34, 0.18, '#FFFFFF', 0, 2.05, 0, 18);
  inner.rotation.x = Math.PI / 2;
  g.add(inner);
  const core = cyl(arena, 0.17, 0.17, 0.2, color, 0, 2.05, 0, 14);
  core.rotation.x = Math.PI / 2;
  g.add(core);
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  return g;
}

/** Wooden crate with edge trim. */
export function crate(arena: MinigameArenaBase, x: number, z: number, s = 0.8, ry = 0): THREE.Group {
  const g = new THREE.Group();
  g.add(box(arena, 1, 1, 1, '#C68B4E', 0, 0.5, 0, 0.8));
  const trim = '#9A6836';
  g.add(box(arena, 1.06, 0.14, 1.06, trim, 0, 0.97, 0, 0.8));
  g.add(box(arena, 1.06, 0.14, 1.06, trim, 0, 0.07, 0, 0.8));
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  g.scale.setScalar(s);
  return g;
}

/** Barrel with metal bands. */
export function barrel(arena: MinigameArenaBase, x: number, z: number, color = '#A9713D', s = 1): THREE.Group {
  const g = new THREE.Group();
  g.add(cyl(arena, 0.42, 0.42, 1.0, color, 0, 0.5, 0, 14, 0.75));
  g.add(cyl(arena, 0.46, 0.46, 0.5, color, 0, 0.5, 0, 14, 0.75));
  for (const y of [0.16, 0.84]) {
    const band = torus(arena, 0.44, 0.045, '#5B6472', 0, y, 0);
    band.rotation.x = Math.PI / 2;
    g.add(band);
  }
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  return g;
}

/** Party flag pole with triangular pennant. */
export function flag(arena: MinigameArenaBase, x: number, z: number, color = '#FF4D6D', s = 1): THREE.Group {
  const g = new THREE.Group();
  g.add(cyl(arena, 0.05, 0.07, 2.6, '#E8E8F0', 0, 1.3, 0, 8));
  g.add(sphere(arena, 0.12, '#FFD21F', 0, 2.68, 0));
  const pennant = cone(arena, 0.34, 1.0, color, 0.5, 2.35, 0, 4);
  pennant.rotation.z = Math.PI / 2;
  pennant.scale.z = 0.18;
  g.add(pennant);
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  return g;
}

/** Street lamp with glowing orb. */
export function lamp(arena: MinigameArenaBase, x: number, z: number, glow = '#FFE9A8'): THREE.Group {
  const g = new THREE.Group();
  g.add(cyl(arena, 0.16, 0.22, 0.25, '#3A4356', 0, 0.12, 0, 10));
  g.add(cyl(arena, 0.06, 0.06, 2.1, '#3A4356', 0, 1.15, 0, 8));
  const orb = mesh(
    arena, new THREE.SphereGeometry(0.3, 14, 11),
    mat(arena, glow, 0.3, { emissive: glow, emissiveIntensity: 0.85 }), 0, 2.42, 0, false,
  );
  g.add(orb);
  g.add(cone(arena, 0.42, 0.35, '#3A4356', 0, 2.78, 0, 10));
  g.position.set(x, 0, z);
  return g;
}

/** Balloon on a string, floating. */
export function balloon(arena: MinigameArenaBase, x: number, y: number, z: number, color = '#FF4D6D', s = 1): THREE.Group {
  const g = new THREE.Group();
  const body = sphere(arena, 0.5, color, 0, 0, 0, 0.35);
  body.scale.y = 1.18;
  g.add(body);
  g.add(cone(arena, 0.09, 0.16, color, 0, -0.64, 0, 8));
  const knot = g.children[1] as THREE.Mesh;
  knot.rotation.x = Math.PI;
  g.add(cyl(arena, 0.015, 0.015, 0.9, '#FFFFFF', 0, -1.1, 0, 5));
  g.position.set(x, y, z);
  g.scale.setScalar(s);
  return g;
}

/** Low hedge / bush blobs row segment. */
export function bush(arena: MinigameArenaBase, x: number, z: number, color = '#2FA85C', s = 1): THREE.Group {
  const g = new THREE.Group();
  g.add(sphere(arena, 0.55, color, 0, 0.42, 0));
  g.add(sphere(arena, 0.42, color, -0.5, 0.32, 0.1));
  g.add(sphere(arena, 0.42, color, 0.5, 0.32, -0.08));
  g.add(sphere(arena, 0.09, '#FF8FAB', 0.3, 0.8, 0.3));
  g.add(sphere(arena, 0.09, '#FFD21F', -0.35, 0.66, 0.35));
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  return g;
}

/** Mushroom (candy/toadstool). */
export function mushroom(arena: MinigameArenaBase, x: number, z: number, cap = '#FF4D6D', s = 1): THREE.Group {
  const g = new THREE.Group();
  g.add(cyl(arena, 0.2, 0.3, 0.65, '#FFF3E0', 0, 0.32, 0, 10));
  const top = sphere(arena, 0.62, cap, 0, 0.72, 0, 0.45);
  top.scale.y = 0.62;
  g.add(top);
  g.add(sphere(arena, 0.13, '#FFFFFF', 0.28, 1.02, 0.25));
  g.add(sphere(arena, 0.1, '#FFFFFF', -0.32, 0.94, 0.3));
  g.add(sphere(arena, 0.09, '#FFFFFF', 0, 1.1, -0.3));
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  return g;
}

/** Star prop (extruded-ish: two rotated boxes + center sphere), emissive gold. */
export function star(arena: MinigameArenaBase, x: number, y: number, z: number, s = 1, color = '#FFD21F'): THREE.Group {
  const g = new THREE.Group();
  const m = mat(arena, color, 0.3, { emissive: color, emissiveIntensity: 0.45 });
  const a = mesh(arena, new THREE.BoxGeometry(0.34, 1.0, 0.2), m, 0, 0, 0, false);
  const b = mesh(arena, new THREE.BoxGeometry(0.34, 1.0, 0.2), m, 0, 0, 0, false);
  b.rotation.z = Math.PI / 2.5;
  const c = mesh(arena, new THREE.BoxGeometry(0.34, 1.0, 0.2), m, 0, 0, 0, false);
  c.rotation.z = -Math.PI / 2.5;
  g.add(a, b, c);
  g.position.set(x, y, z);
  g.scale.setScalar(s);
  return g;
}

/** Rounded platform edge trim: torus ring lying flat. */
export function ringTrim(arena: MinigameArenaBase, radius: number, color: string, y = 0.02, tube = 0.09): THREE.Mesh {
  const t = torus(arena, radius, tube, color, 0, y, 0);
  t.rotation.x = Math.PI / 2;
  t.castShadow = false;
  return t;
}

/** Distant low hills ring (flattened spheres) for horizon depth. */
export function hills(arena: MinigameArenaBase, radius = 24, color = '#7ED491', count = 8): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + 0.4;
    const h = sphere(arena, 5 + (i % 3) * 1.6, color, Math.cos(a) * radius, -2.6, Math.sin(a) * radius - 4, 0.95);
    h.scale.y = 0.55;
    h.castShadow = false;
    g.add(h);
  }
  return g;
}
