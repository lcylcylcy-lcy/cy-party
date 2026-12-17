import * as THREE from 'three';

export interface PartyEnvironmentHandles {
  group: THREE.Group;
  pedestalGroup: THREE.Group;
  pedestalAccentMat: THREE.MeshStandardMaterial;
  pedestalGlowMat: THREE.MeshBasicMaterial;
  floatingDice: THREE.Group;
  floatingStars: THREE.Group[];
  clouds: { group: THREE.Group; basePos: THREE.Vector3; speed: number; phase: number }[];
  setShowcaseVisible: (visible: boolean) => void;
  update: (elapsed: number, delta: number, targetColor: THREE.Color) => void;
  dispose: () => void;
}

function createStageTopTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;

    // Warm cream base
    ctx.fillStyle = '#FFF9F0';
    ctx.fillRect(0, 0, size, size);

    // Cheerful pastel party radial wedges
    const wedges = 16;
    for (let i = 0; i < wedges; i++) {
      const a0 = (i / wedges) * Math.PI * 2;
      const a1 = ((i + 1) / wedges) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, size * 0.46, a0, a1);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? '#FFE8CC' : '#E7F4FF';
      ctx.fill();
    }

    // Inner soft warm pastel stage circle so the pure white figurine stands out crisply
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.29, 0, Math.PI * 2);
    ctx.fillStyle = '#FFE3C6';
    ctx.fill();

    ctx.lineWidth = 8;
    ctx.strokeStyle = '#FFD166';
    ctx.stroke();

    // Decorative inner dashed ring
    ctx.beginPath();
    ctx.setLineDash([14, 12]);
    ctx.arc(cx, cy, size * 0.37, 0, Math.PI * 2);
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255, 138, 101, 0.45)';
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.06,
      size / 2,
      size / 2,
      size * 0.48,
    );
    grad.addColorStop(0, 'rgba(35, 55, 95, 0.38)');
    grad.addColorStop(0.55, 'rgba(35, 55, 95, 0.16)');
    grad.addColorStop(1, 'rgba(35, 55, 95, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStarShape(outerR: number, innerR: number, points = 5): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const angle = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function createDiceProp(
  geometries: THREE.BufferGeometry[],
  materials: THREE.Material[],
): THREE.Group {
  const dice = new THREE.Group();
  dice.name = 'FloatingPartyDie';

  // Rounded cube body via ExtrudeGeometry with bevels
  const s = 0.28;
  const roundedRect = new THREE.Shape();
  const r = 0.07;
  roundedRect.moveTo(-s + r, -s);
  roundedRect.lineTo(s - r, -s);
  roundedRect.quadraticCurveTo(s, -s, s, -s + r);
  roundedRect.lineTo(s, s - r);
  roundedRect.quadraticCurveTo(s, s, s - r, s);
  roundedRect.lineTo(-s + r, s);
  roundedRect.quadraticCurveTo(-s, s, -s, s - r);
  roundedRect.lineTo(-s, -s + r);
  roundedRect.quadraticCurveTo(-s, -s, -s + r, -s);

  const dieGeo = new THREE.ExtrudeGeometry(roundedRect, {
    depth: s * 1.68,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 4,
  });
  dieGeo.center();
  geometries.push(dieGeo);

  const dieMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#FFFBF2'),
    roughness: 0.18,
    metalness: 0.02,
    clearcoat: 0.7,
    clearcoatRoughness: 0.15,
  });
  materials.push(dieMat);

  const dieMesh = new THREE.Mesh(dieGeo, dieMat);
  dieMesh.castShadow = true;
  dice.add(dieMesh);

  // Colored pips on faces
  const pipGeo = new THREE.SphereGeometry(0.044, 12, 10);
  pipGeo.scale(1, 1, 0.45);
  geometries.push(pipGeo);

  const redPipMat = new THREE.MeshStandardMaterial({ color: '#FF5A6E', roughness: 0.35 });
  const bluePipMat = new THREE.MeshStandardMaterial({ color: '#2E9BFF', roughness: 0.35 });
  materials.push(redPipMat, bluePipMat);

  // Face 1 (+Z)
  const p1 = new THREE.Mesh(pipGeo, redPipMat);
  p1.position.set(0, 0, 0.305);
  dice.add(p1);

  // Face 4 (-Z)
  const offsets4: [number, number][] = [
    [-0.11, -0.11],
    [0.11, -0.11],
    [-0.11, 0.11],
    [0.11, 0.11],
  ];
  offsets4.forEach(([x, y]) => {
    const pip = new THREE.Mesh(pipGeo, bluePipMat);
    pip.position.set(x, y, -0.305);
    dice.add(pip);
  });

  // Face 2 (+Y)
  [-0.095, 0.095].forEach((o) => {
    const pip = new THREE.Mesh(pipGeo, bluePipMat);
    pip.rotation.x = Math.PI / 2;
    pip.position.set(o, 0.305, o);
    dice.add(pip);
  });

  // Face 3 (+X)
  [-0.105, 0, 0.105].forEach((o) => {
    const pip = new THREE.Mesh(pipGeo, bluePipMat);
    pip.rotation.y = Math.PI / 2;
    pip.position.set(0.305, o, o);
    dice.add(pip);
  });

  return dice;
}

function createTreeProp(
  geometries: THREE.BufferGeometry[],
  trunkMat: THREE.Material,
  canopyMat: THREE.Material,
  fruitMat: THREE.Material,
): THREE.Group {
  const tree = new THREE.Group();

  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.16, 0.65, 12);
  geometries.push(trunkGeo);
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 0.325;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const tier1Geo = new THREE.SphereGeometry(0.46, 16, 14);
  tier1Geo.scale(1.05, 0.85, 1.05);
  geometries.push(tier1Geo);
  const tier1 = new THREE.Mesh(tier1Geo, canopyMat);
  tier1.position.y = 0.82;
  tier1.castShadow = true;
  tier1.receiveShadow = true;
  tree.add(tier1);

  const tier2Geo = new THREE.SphereGeometry(0.33, 16, 14);
  geometries.push(tier2Geo);
  const tier2 = new THREE.Mesh(tier2Geo, canopyMat);
  tier2.position.set(0.12, 1.12, -0.06);
  tier2.castShadow = true;
  tree.add(tier2);

  const berryGeo = new THREE.SphereGeometry(0.065, 10, 8);
  geometries.push(berryGeo);
  const b1 = new THREE.Mesh(berryGeo, fruitMat);
  b1.position.set(0.36, 0.84, 0.24);
  const b2 = new THREE.Mesh(berryGeo, fruitMat);
  b2.position.set(-0.32, 0.78, 0.26);
  tree.add(b1, b2);

  return tree;
}

export function createPartyEnvironment(maxAnisotropy: number): PartyEnvironmentHandles {
  const group = new THREE.Group();
  group.name = 'PartyStageEnvironment';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  // 1. Procedural Gradient Sky Dome
  const skyGeo = new THREE.SphereGeometry(48, 32, 24);
  geometries.push(skyGeo);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#2E8EFF') },
      midColor: { value: new THREE.Color('#92D2FF') },
      bottomColor: { value: new THREE.Color('#FFF0CF') },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = mix(bottomColor, midColor, smoothstep(-0.12, 0.22, h));
        col = mix(col, topColor, smoothstep(0.22, 0.75, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  materials.push(skyMat);
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyDome);

  // 2. Contact shadow + Central Solo Pedestal wrapped in toggleable pedestalGroup
  const pedestalGroup = new THREE.Group();
  pedestalGroup.name = 'SoloShowcasePedestal';
  group.add(pedestalGroup);

  const shadowTex = createContactShadowTexture();
  textures.push(shadowTex);
  const contactGeo = new THREE.PlaneGeometry(1.15, 1.15);
  contactGeo.rotateX(-Math.PI / 2);
  geometries.push(contactGeo);
  const contactMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  materials.push(contactMat);
  const contactShadow = new THREE.Mesh(contactGeo, contactMat);
  contactShadow.position.y = 0.005;
  pedestalGroup.add(contactShadow);

  const stageTopTex = createStageTopTexture(maxAnisotropy);
  textures.push(stageTopTex);

  const stageTopGeo = new THREE.CylinderGeometry(1.52, 1.56, 0.14, 48);
  geometries.push(stageTopGeo);
  const stageTopMat = new THREE.MeshStandardMaterial({
    map: stageTopTex,
    roughness: 0.36,
    metalness: 0.06,
  });
  materials.push(stageTopMat);
  const stageTop = new THREE.Mesh(stageTopGeo, stageTopMat);
  stageTop.position.y = -0.07;
  stageTop.receiveShadow = true;
  stageTop.castShadow = true;
  pedestalGroup.add(stageTop);

  const goldTrimGeo = new THREE.TorusGeometry(1.55, 0.065, 16, 48);
  goldTrimGeo.rotateX(Math.PI / 2);
  geometries.push(goldTrimGeo);
  const goldMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#FFC414'),
    roughness: 0.16,
    metalness: 0.84,
  });
  materials.push(goldMat);
  const goldTrim = new THREE.Mesh(goldTrimGeo, goldMat);
  goldTrim.position.y = -0.02;
  goldTrim.castShadow = true;
  pedestalGroup.add(goldTrim);

  const pedestalAccentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#FF2E54'),
    roughness: 0.28,
    metalness: 0.15,
    emissive: new THREE.Color('#FF2E54'),
    emissiveIntensity: 0.2,
  });
  const pedestalGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#FF2E54'),
    transparent: true,
    opacity: 0.34,
  });
  materials.push(pedestalAccentMat, pedestalGlowMat);

  const baseGeo = new THREE.CylinderGeometry(1.66, 1.82, 0.28, 48);
  geometries.push(baseGeo);
  const baseMesh = new THREE.Mesh(baseGeo, pedestalAccentMat);
  baseMesh.position.y = -0.27;
  baseMesh.receiveShadow = true;
  baseMesh.castShadow = true;
  pedestalGroup.add(baseMesh);

  const glowRingGeo = new THREE.TorusGeometry(1.74, 0.04, 12, 48);
  glowRingGeo.rotateX(Math.PI / 2);
  geometries.push(glowRingGeo);
  const glowRing = new THREE.Mesh(glowRingGeo, pedestalGlowMat);
  glowRing.position.y = -0.15;
  pedestalGroup.add(glowRing);

  // 4. Expanded Floating Party Island under the pedestal(s)
  const islandGroup = new THREE.Group();
  islandGroup.position.y = -0.41;
  group.add(islandGroup);

  const grassGeo = new THREE.CylinderGeometry(5.5, 5.2, 0.42, 44);
  geometries.push(grassGeo);
  const grassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#34CF6E'),
    roughness: 0.88,
    metalness: 0.0,
  });
  materials.push(grassMat);
  const grassMesh = new THREE.Mesh(grassGeo, grassMat);
  grassMesh.position.y = -0.21;
  grassMesh.receiveShadow = true;
  islandGroup.add(grassMesh);

  const cliffGeo = new THREE.CylinderGeometry(5.1, 2.25, 1.55, 24);
  geometries.push(cliffGeo);
  const cliffMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#DF8F4F'),
    roughness: 0.94,
    metalness: 0.0,
  });
  materials.push(cliffMat);
  const cliffMesh = new THREE.Mesh(cliffGeo, cliffMat);
  cliffMesh.position.y = -1.18;
  islandGroup.add(cliffMesh);

  const tileGeo = new THREE.CylinderGeometry(0.32, 0.34, 0.1, 20);
  geometries.push(tileGeo);
  const tilePalette = ['#FF2E54', '#1689FF', '#FFB800', '#0AC470', '#7C3AED'];
  const tileMats = tilePalette.map((hex) => {
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.3, metalness: 0.08 });
    materials.push(m);
    return m;
  });

  const tileCount = 16;
  for (let i = 0; i < tileCount; i++) {
    const angle = (i / tileCount) * Math.PI * 2 + 0.15;
    const radius = 3.9;
    const tile = new THREE.Mesh(tileGeo, tileMats[i % tileMats.length]);
    tile.position.set(Math.cos(angle) * radius, 0.04, Math.sin(angle) * radius);
    tile.receiveShadow = true;
    tile.castShadow = true;
    islandGroup.add(tile);
  }

  const trunkMat = new THREE.MeshStandardMaterial({ color: '#9C5E3C', roughness: 0.9 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: '#22BA5D', roughness: 0.78 });
  const fruitMat = new THREE.MeshStandardMaterial({ color: '#FF2E54', roughness: 0.24, metalness: 0.08 });
  materials.push(trunkMat, canopyMat, fruitMat);

  const treeSpots: [number, number, number][] = [
    [-4.15, -2.35, 1.0],
    [4.15, -2.25, 0.94],
    [-3.9, 2.75, 0.88],
    [4.05, 2.65, 0.95],
  ];
  treeSpots.forEach(([tx, tz, scale]) => {
    const tree = createTreeProp(geometries, trunkMat, canopyMat, fruitMat);
    tree.position.set(tx, 0, tz);
    tree.scale.setScalar(scale);
    islandGroup.add(tree);
  });

  // 5. Floating Giant Party Die & Collectible Gold Stars
  const floatingDice = createDiceProp(geometries, materials);
  floatingDice.position.set(-1.95, 1.15, -0.75);
  group.add(floatingDice);

  const starShape = createStarShape(0.24, 0.11, 5);
  const starGeo = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 3,
  });
  starGeo.center();
  geometries.push(starGeo);

  const starMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#FFD23F'),
    roughness: 0.16,
    metalness: 0.86,
    emissive: new THREE.Color('#FFB703'),
    emissiveIntensity: 0.16,
  });
  materials.push(starMat);

  const floatingStars: THREE.Group[] = [];
  const starCoords: [number, number, number][] = [
    [1.95, 1.25, -0.55],
    [2.35, 1.95, -1.7],
    [-2.35, 1.9, -1.85],
  ];
  starCoords.forEach(([sx, sy, sz], idx) => {
    const sg = new THREE.Group();
    const sm = new THREE.Mesh(starGeo, starMat);
    sm.castShadow = true;
    sg.add(sm);
    sg.position.set(sx, sy, sz);
    sg.userData.baseY = sy;
    sg.userData.phase = idx * 1.6;
    group.add(sg);
    floatingStars.push(sg);
  });

  // 6. Distant Floating Pastel Islands & Clouds for layered depth
  const distantIslandGeo = new THREE.CylinderGeometry(2.2, 1.0, 1.2, 16);
  const distantGrassGeo = new THREE.CylinderGeometry(2.35, 2.2, 0.3, 16);
  geometries.push(distantIslandGeo, distantGrassGeo);

  const distantPositions: [number, number, number, number][] = [
    [-10.5, -1.8, -11, 1.25],
    [11.0, -1.2, -13, 1.4],
    [0.5, -2.5, -17, 1.7],
  ];
  distantPositions.forEach(([dx, dy, dz, ds]) => {
    const dg = new THREE.Group();
    const dCliff = new THREE.Mesh(distantIslandGeo, cliffMat);
    dCliff.position.y = -0.6;
    const dGrass = new THREE.Mesh(distantGrassGeo, grassMat);
    dGrass.position.y = 0.15;
    dg.add(dCliff, dGrass);
    dg.position.set(dx, dy, dz);
    dg.scale.setScalar(ds);
    group.add(dg);
  });

  // Puffy Stylized Clouds
  const cloudMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#FFFFFF'),
    roughness: 0.95,
    metalness: 0.0,
  });
  materials.push(cloudMat);
  const puffGeo = new THREE.SphereGeometry(0.65, 14, 12);
  geometries.push(puffGeo);

  const clouds: PartyEnvironmentHandles['clouds'] = [];
  const cloudConfigs: [number, number, number, number, number][] = [
    [-7.5, 4.2, -9.5, 1.05, 0.22],
    [7.2, 4.8, -11.0, 1.25, 0.16],
    [-3.2, 5.6, -15.5, 1.45, 0.14],
    [5.0, 3.6, -7.8, 0.85, 0.25],
  ];
  cloudConfigs.forEach(([cx, cy, cz, scale, speed], idx) => {
    const cg = new THREE.Group();
    const offsets: [number, number, number, number][] = [
      [0, 0, 0, 1],
      [-0.65, -0.14, 0.08, 0.78],
      [0.68, -0.12, -0.05, 0.82],
      [0.18, 0.28, 0.05, 0.72],
    ];
    offsets.forEach(([ox, oy, oz, os]) => {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      m.position.set(ox, oy, oz);
      m.scale.setScalar(os);
      cg.add(m);
    });
    const basePos = new THREE.Vector3(cx, cy, cz);
    cg.position.copy(basePos);
    cg.scale.setScalar(scale);
    group.add(cg);
    clouds.push({ group: cg, basePos, speed, phase: idx * 1.4 });
  });

  return {
    group,
    pedestalGroup,
    pedestalAccentMat,
    pedestalGlowMat,
    floatingDice,
    floatingStars,
    clouds,
    setShowcaseVisible: (visible: boolean) => {
      pedestalGroup.visible = visible;
    },
    update: (elapsed: number, delta: number, targetColor: THREE.Color) => {
      const dt = Math.min(delta, 0.05);
      // Smoothly transition pedestal ring color toward active player color
      pedestalAccentMat.color.lerp(targetColor, 1 - Math.exp(-8 * dt));
      pedestalAccentMat.emissive.lerp(targetColor, 1 - Math.exp(-8 * dt));
      pedestalGlowMat.color.lerp(targetColor, 1 - Math.exp(-8 * dt));

      // Floating party die bob & spin
      floatingDice.position.y = 1.15 + Math.sin(elapsed * 1.6) * 0.12;
      floatingDice.rotation.y = elapsed * 0.55;
      floatingDice.rotation.x = Math.sin(elapsed * 1.1) * 0.25 + 0.25;

      // Floating stars bob & spin
      for (const star of floatingStars) {
        const phase = star.userData.phase as number;
        const baseY = star.userData.baseY as number;
        star.position.y = baseY + Math.sin(elapsed * 1.9 + phase) * 0.14;
        star.rotation.y = elapsed * 0.9 + phase;
      }

      // Gentle drifting clouds
      for (const cloud of clouds) {
        cloud.group.position.x =
          cloud.basePos.x + Math.sin(elapsed * cloud.speed + cloud.phase) * 0.85;
        cloud.group.position.y =
          cloud.basePos.y + Math.cos(elapsed * cloud.speed * 1.3 + cloud.phase) * 0.16;
      }
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
