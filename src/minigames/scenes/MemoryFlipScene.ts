import * as THREE from 'three';
import { audioManager } from '../../audio/AudioManager';
import type { GameSettings } from '../../core/types';
import type {
  MinigameParticipant,
  MinigameSceneCallbacks,
  MinigameSceneHandle,
  MinigameScoreEntry,
} from '../core/types';
import { MinigameArenaBase } from './MinigameArenaBase';
import { box, cloud, cone, cyl, hills, mat, ringTrim, sphere, star } from './DecorKit';

type CardSymbolId =
  | 'star'
  | 'coin'
  | 'crown'
  | 'heart'
  | 'clover'
  | 'candy'
  | 'gem'
  | 'moon'
  | 'apple'
  | 'flower';

interface SymbolMeta {
  id: CardSymbolId;
  label: string;
  bg: string;
  fg: string;
}

const CARD_SYMBOLS: SymbolMeta[] = [
  { id: 'star', label: '星星', bg: '#FFF7CC', fg: '#F59E0B' },
  { id: 'coin', label: '金幣', bg: '#FEF3C7', fg: '#D97706' },
  { id: 'crown', label: '皇冠', bg: '#FFE4E6', fg: '#E11D48' },
  { id: 'heart', label: '愛心', bg: '#FCE7F3', fg: '#EC4899' },
  { id: 'clover', label: '四葉草', bg: '#DCFCE7', fg: '#16A34A' },
  { id: 'candy', label: '糖果', bg: '#EDE9FE', fg: '#7C3AED' },
  { id: 'gem', label: '寶石', bg: '#CFFAFE', fg: '#0891B2' },
  { id: 'moon', label: '月亮', bg: '#E0E7FF', fg: '#4F46E5' },
  { id: 'apple', label: '蘋果', bg: '#FEE2E2', fg: '#DC2626' },
  { id: 'flower', label: '花朵', bg: '#FCE7F3', fg: '#DB2777' },
];

// 4 cols x 5 rows = 20 cards / 10 pairs (was 4x3 = 12 cards / 6 pairs)
const GRID_COLS = 4;
const GRID_ROWS = 5;
const PAIR_COUNT = CARD_SYMBOLS.length;
const MEMORIZE_SECONDS = 5;
const GAME_SECONDS = 75;
const TURN_SECONDS = 12; // per-turn limit: nobody can stall the clock

/** Fisher-Yates shuffle: every arrangement equally likely, pairs stay intact. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffledDeck(rand: () => number = Math.random): SymbolMeta[] {
  const deck = [...CARD_SYMBOLS, ...CARD_SYMBOLS];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

interface Card3D {
  index: number;
  symbol: SymbolMeta;
  pivot: THREE.Group;
  hitMesh: THREE.Mesh;
  faceUp: boolean;
  matched: boolean;
  ringMat: THREE.MeshBasicMaterial;
  targetFlipRad: number;
  currentFlipRad: number;
  baseX: number;
  popTimer: number; // scale pop when flipped / matched
  shakeTimer: number; // mismatch wobble
  denyTimer: number; // grey ring flash after a tap that did nothing
}

function createCardFaceTexture(sym: SymbolMeta): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = sym.bg;
  ctx.fillRect(0, 0, 256, 320);

  ctx.strokeStyle = sym.fg;
  ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, 228, 292);

  ctx.save();
  ctx.translate(128, 145);
  ctx.fillStyle = sym.fg;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 6;

  if (sym.id === 'star') {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 64 : 28;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (sym.id === 'coin') {
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFDF5';
    ctx.fillRect(-10, -28, 20, 56);
  } else if (sym.id === 'crown') {
    ctx.beginPath();
    ctx.moveTo(-54, 34);
    ctx.lineTo(-58, -26);
    ctx.lineTo(-24, 2);
    ctx.lineTo(0, -40);
    ctx.lineTo(24, 2);
    ctx.lineTo(58, -26);
    ctx.lineTo(54, 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (sym.id === 'heart') {
    ctx.beginPath();
    ctx.moveTo(0, 48);
    ctx.bezierCurveTo(-68, 8, -62, -52, 0, -20);
    ctx.bezierCurveTo(62, -52, 68, 8, 0, 48);
    ctx.fill();
    ctx.stroke();
  } else if (sym.id === 'clover') {
    const offsets: [number, number][] = [
      [0, -26],
      [0, 26],
      [-26, 0],
      [26, 0],
    ];
    offsets.forEach(([ox, oy]) => {
      ctx.beginPath();
      ctx.arc(ox, oy, 26, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (sym.id === 'gem') {
    ctx.beginPath();
    ctx.moveTo(-52, -18);
    ctx.lineTo(-24, -48);
    ctx.lineTo(24, -48);
    ctx.lineTo(52, -18);
    ctx.lineTo(0, 54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-52, -18);
    ctx.lineTo(52, -18);
    ctx.moveTo(-24, -48);
    ctx.lineTo(0, 54);
    ctx.moveTo(24, -48);
    ctx.lineTo(0, 54);
    ctx.stroke();
  } else if (sym.id === 'moon') {
    ctx.beginPath();
    ctx.arc(0, 0, 54, Math.PI * 0.35, Math.PI * 1.65);
    ctx.bezierCurveTo(-6, -34, -6, 34, Math.cos(Math.PI * 0.35) * 54, Math.sin(Math.PI * 0.35) * 54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (sym.id === 'apple') {
    ctx.beginPath();
    ctx.arc(-24, 14, 34, 0, Math.PI * 2);
    ctx.arc(24, 14, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.quadraticCurveTo(4, -38, 18, -48);
    ctx.stroke();
    ctx.fillStyle = '#16A34A';
    ctx.beginPath();
    ctx.ellipse(30, -42, 22, 11, -0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (sym.id === 'flower') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 34, Math.sin(a) * 34, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 1.6);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = '#1E293B';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(sym.label, 128, 266);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createCardBackTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FF3864';
  ctx.fillRect(0, 0, 256, 320);

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, 228, 292);

  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  for (let y = 40; y < 290; y += 44) {
    for (let x = 44; x < 220; x += 44) {
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = '#FFE14D';
  ctx.beginPath();
  ctx.arc(128, 160, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FF3864';
  ctx.font = 'bold 48px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 128, 164);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createMemoryFlipScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
  seed?: number;
  localPlayerId?: string | null;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const seededRand = options.seed !== undefined ? mulberry32(options.seed) : Math.random;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#2D8CFF',
    skyBottom: '#FFF1D6',
    fogColor: '#98D9FF',
    fov: 44,
  });

  // Candy Card Table
  const tableGeo = arena.trackGeometry(new THREE.BoxGeometry(10.6, 0.55, 10.4));
  const tableMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#FDE68A', roughness: 0.45 }),
  );
  const table = new THREE.Mesh(tableGeo, tableMat);
  table.position.set(0, -0.28, 0.55);
  table.receiveShadow = true;
  arena.scene.add(table);

  const clothGeo = arena.trackGeometry(new THREE.BoxGeometry(9.6, 0.08, 9.4));
  const clothMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#0EA5E9', roughness: 0.55 }),
  );
  const cloth = new THREE.Mesh(clothGeo, clothMat);
  cloth.position.set(0, 0.02, 0.55);
  cloth.receiveShadow = true;
  arena.scene.add(cloth);

  // --- Decor: magic card-table room (all outside the 4x5 card grid) ---
  const ground = cyl(arena, 15, 15.6, 0.55, '#3730A3', 0, -0.3, 0, 40, 0.85);
  ground.castShadow = false;
  arena.scene.add(ground, ringTrim(arena, 13.6, '#F59E0B', -0.01, 0.12));
  arena.scene.add(hills(arena, 23, '#6366F1', 6));
  arena.scene.add(
    cloud(arena, -11, 7.5, -9, 1.4),
    cloud(arena, 11, 8.5, -8, 1.6),
    cloud(arena, 0, 9.8, -13, 1.8),
  );
  // gold table rim + corner gems
  for (const sz of [-1, 1]) arena.scene.add(box(arena, 10.7, 0.16, 0.22, '#F59E0B', 0, -0.04, 0.55 + sz * 5.14, 0.35));
  for (const sx of [-1, 1]) {
    arena.scene.add(box(arena, 0.22, 0.16, 10.5, '#F59E0B', sx * 5.24, -0.04, 0.55, 0.35));
    for (const sz of [-1, 1]) arena.scene.add(sphere(arena, 0.2, '#EC4899', sx * 5.24, 0.08, 0.55 + sz * 5.14, 0.3));
  }
  // candles on table corners (short pair in front +Z)
  const candle = (x: number, z: number, h: number) => {
    const g = new THREE.Group();
    g.add(cyl(arena, 0.3, 0.36, 0.12, '#92400E', 0, 0.06, 0, 12));
    g.add(cyl(arena, 0.17, 0.19, h, '#FFF7E0', 0, 0.12 + h / 2, 0, 12));
    const flame = cone(arena, 0.13, 0.42, '#FFB800', 0, 0.32 + h, 0, 10);
    flame.material = mat(arena, '#FFB800', 0.3, { emissive: '#FF8A00', emissiveIntensity: 0.95 });
    flame.castShadow = false;
    g.add(flame);
    g.position.set(x, 0.0, z);
    return g;
  };
  arena.scene.add(candle(-4.55, -4.0, 0.95), candle(4.55, -4.0, 0.95));
  arena.scene.add(candle(-4.7, 5.0, 0.45), candle(4.7, 5.0, 0.45));
  // spell-book stacks on the floor beside the table
  const bookStack = (x: number, z: number, flip: number) => {
    const g = new THREE.Group();
    const cols = ['#7C3AED', '#E11D48', '#0EA5E9'];
    cols.forEach((c, i) => {
      const b = box(arena, 1.5 - i * 0.22, 0.34, 1.05 - i * 0.12, c, 0, 0.18 + i * 0.36, 0, 0.7);
      b.rotation.y = flip * (i - 1) * 0.28;
      g.add(b);
    });
    const pages = box(arena, 1.02, 0.1, 0.72, '#FFF7E0', 0, 1.3, 0, 0.9);
    pages.rotation.y = flip * 0.28;
    g.add(pages, star(arena, 0, 1.85, 0, 0.55));
    g.position.set(x, -0.02, z);
    return g;
  };
  arena.scene.add(bookStack(-7.1, -1.6, 1), bookStack(7.1, 1.4, -1));
  // floating magic stars + sparkle dots on the carpet
  arena.scene.add(
    star(arena, -6.4, 3.5, -5.5, 0.95),
    star(arena, 6.4, 4.0, -5.0, 1.1, '#F9A8D4'),
    star(arena, -4.6, 4.8, -6.8, 0.75, '#67E8F9'),
    star(arena, 4.8, 3.1, -7.0, 0.8),
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4;
    const dot = cyl(arena, 0.2, 0.2, 0.05, i % 2 ? '#FDE68A' : '#A5B4FC', Math.cos(a) * 9.6, 0.0, Math.sin(a) * 9.6, 10);
    dot.castShadow = false;
    arena.scene.add(dot);
  }

  // Actors standing around back edge of the table cheering
  const spawnCoords: [number, number, number][] = participants.map((_, idx) => {
    const x = (idx - (participants.length - 1) / 2) * 2.3;
    return [x, 0.0, -5.85];
  });
  const actors = arena.spawnActors(participants, spawnCoords, 0.9);
  actors.forEach((a) => {
    a.headingYaw = 0;
  });

  // Build 20 shuffled 3D cards (4 cols x 5 rows); fresh random order every game
  const deckSymbols = shuffledDeck(seededRand);
  const backTex = arena.trackTexture(createCardBackTexture());
  const cardBackMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.3 }),
  );
  const cardEdgeMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.3, metalness: 0.35 }),
  );
  const faceMatCache = new Map<CardSymbolId, THREE.MeshStandardMaterial>();
  for (const sym of CARD_SYMBOLS) {
    const tex = arena.trackTexture(createCardFaceTexture(sym));
    faceMatCache.set(
      sym.id,
      arena.trackMaterial(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.28 })),
    );
  }

  const cardGeo = arena.trackGeometry(new THREE.BoxGeometry(1.42, 0.1, 1.74));
  // Oversized invisible hit box: phone taps near a card edge still count.
  const hitGeo = arena.trackGeometry(new THREE.BoxGeometry(1.84, 0.4, 1.9));
  const hitMat = arena.trackMaterial(
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, colorWrite: false, depthWrite: false }),
  );
  const cardRingGeo = arena.trackGeometry(new THREE.RingGeometry(0.86, 1.02, 28));
  cardRingGeo.rotateX(-Math.PI / 2);
  const cards: Card3D[] = [];
  const raycastTargets: THREE.Mesh[] = [];

  for (let i = 0; i < GRID_COLS * GRID_ROWS; i++) {
    const col = i % GRID_COLS;
    const row = Math.floor(i / GRID_COLS);
    const x = (col - (GRID_COLS - 1) / 2) * 1.86;
    const z = (row - (GRID_ROWS - 1) / 2) * 1.94 + 0.55;

    const sym = deckSymbols[i];
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.15, z);

    // BoxGeometry material order: +x, -x, +y (top=front when flip=0), -y (bottom=back when flip=PI), +z, -z
    const mats = [
      cardEdgeMat,
      cardEdgeMat,
      faceMatCache.get(sym.id)!,
      cardBackMat,
      cardEdgeMat,
      cardEdgeMat,
    ];
    // purple-gold backing frame: gives the card a visible border/thickness
    const backing = box(arena, 1.54, 0.05, 1.86, '#6D28D9', 0, -0.045, 0, 0.4);
    backing.castShadow = false;
    pivot.add(backing);
    const mesh = new THREE.Mesh(cardGeo, mats);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.cardIndex = i;
    pivot.add(mesh);
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.y = 0.08;
    hitMesh.userData.cardIndex = i;
    pivot.add(hitMesh);
    arena.scene.add(pivot);
    // Flat state ring on the table (does not flip with the card).
    const ringMat = arena.trackMaterial(
      new THREE.MeshBasicMaterial({ color: '#FFD21F', transparent: true, opacity: 0, side: THREE.DoubleSide }),
    );
    const ring = new THREE.Mesh(cardRingGeo, ringMat);
    ring.position.set(x, 0.075, z);
    ring.scale.set(1, 1, 1.18);
    arena.scene.add(ring);

    raycastTargets.push(hitMesh);
    cards.push({
      index: i,
      symbol: sym,
      pivot,
      hitMesh,
      faceUp: true,
      matched: false,
      ringMat,
      targetFlipRad: 0,
      currentFlipRad: 0,
      baseX: x,
      popTimer: 0,
      shakeTimer: 0,
      denyTimer: 0,
    });
  }

  arena.camera.position.set(0, 12.6, 9.4);
  arena.camera.lookAt(0, 0.15, 0.45);

  const scores: Record<string, number> = {};
  participants.forEach((p) => {
    scores[p.playerId] = 0;
  });

  // Each AI has its own memory with a difficulty-based capacity; publicly
  // flipped cards are encoded imperfectly, like a human watching the table.
  const aiMemories = new Map<string, Map<number, CardSymbolId>>();
  for (const participant of participants) {
    if (participant.controlType === 'ai') aiMemories.set(participant.playerId, new Map());
  }
  function aiCapacity(diff: string | undefined): number {
    return diff === 'hard' ? 20 : diff === 'normal' ? 12 : 7;
  }
  function aiEncode(playerId: string, diff: string | undefined, card: Card3D): void {
    const memory = aiMemories.get(playerId);
    if (!memory) return;
    memory.delete(card.index); // refresh recency
    memory.set(card.index, card.symbol.id);
    while (memory.size > aiCapacity(diff)) {
      const oldest = memory.keys().next().value as number;
      memory.delete(oldest);
    }
  }
  // During the memorise phase each AI takes in only part of the board.
  for (const participant of participants) {
    if (participant.controlType !== 'ai') continue;
    const take =
      participant.aiDifficulty === 'hard' ? 14 : participant.aiDifficulty === 'normal' ? 8 : 4;
    const order = cards.map((c) => c.index);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    order.slice(0, take).forEach((idx) => aiEncode(participant.playerId, participant.aiDifficulty, cards[idx]));
  }

  let running = false;
  let finished = false;
  let totalTimeLeft = GAME_SECONDS;
  let memorizationTimer = MEMORIZE_SECONDS;
  let inMemorizePhase = true;
  // Random starting player each game so nobody always goes first
  let activeTurnIdx = Math.floor(seededRand() * participants.length);
  let luckyTarget: SymbolMeta = CARD_SYMBOLS[0];
  let firstPick: Card3D | null = null;
  let secondPick: Card3D | null = null;
  let resolveWaitTimer = 0;
  let aiThinkTimer = 0.85;
  let turnTimer = TURN_SECONDS;
  let matchedPairs = 0;
  let lastHudEmit = 0;
  let statusTag: string | null = '記住牌面位置！';
  // Human tap-denied hint; separate from statusTag because the turn banner
  // rewrites statusTag every frame and would erase the hint instantly.
  let hintTag: string | null = null;
  let hintTagTimer = 0;
  function showHint(tag: string): void {
    hintTag = tag;
    hintTagTimer = 0.95;
  }

  function pickNextLuckyTarget(): void {
    const remaining = cards.filter((c) => !c.matched);
    if (remaining.length === 0) return;
    const fresh = remaining.filter((c) => c.symbol.id !== luckyTarget.id);
    const pool = fresh.length > 0 ? fresh : remaining;
    luckyTarget = pool[Math.floor(Math.random() * pool.length)].symbol;
  }

  function rememberCard(card: Card3D): void {
    for (const participant of participants) {
      if (participant.controlType !== 'ai') continue;
      const encodeChance =
        participant.aiDifficulty === 'hard' ? 1 : participant.aiDifficulty === 'normal' ? 0.85 : 0.6;
      if (Math.random() < encodeChance) {
        aiEncode(participant.playerId, participant.aiDifficulty, card);
      }
    }
  }

  function flipCardUp(card: Card3D): void {
    card.faceUp = true;
    card.targetFlipRad = 0;
    rememberCard(card);
  }

  function flipCardDown(card: Card3D): void {
    card.faceUp = false;
    card.targetFlipRad = Math.PI;
  }

  function advanceTurn(): void {
    activeTurnIdx = (activeTurnIdx + 1) % participants.length;
    pickNextLuckyTarget();
    aiThinkTimer = 0.85;
    turnTimer = TURN_SECONDS;
  }

  // A human tap that cannot flip anything: grey ring flash + dull sound +
  // hint, so the tap never feels swallowed.
  function denyTap(card: Card3D | null, hint: string): void {
    if (card && card.denyTimer <= 0) card.denyTimer = 0.4;
    audioManager.play('back');
    showHint(hint);
  }

  function handleSelectCard(card: Card3D): void {
    if (card.matched || card.faceUp || resolveWaitTimer > 0) return;

    audioManager.play('switch');
    card.popTimer = 0.3;
    arena.spawnBurst(
      card.pivot.position.clone().add(new THREE.Vector3(0, 0.45, 0)),
      participants[activeTurnIdx]?.colorHex ?? '#FFD21F',
      5,
    );
    flipCardUp(card);

    if (!firstPick) {
      firstPick = card;
      return;
    }

    secondPick = card;
    resolveWaitTimer = 0.88;
  }

  // Pointer Raycaster for Direct 3D Card Tapping
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  const onCanvasPointerDown = (e: PointerEvent) => {
    if (!running || finished) return;
    const rect = arena.renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointerNdc, arena.camera);
    const hits = raycaster.intersectObjects(raycastTargets, false);
    if (hits.length === 0) return; // tapped empty table, not a card
    const idx = hits[0].object.userData.cardIndex as number;
    const card = cards[idx];
    if (!card) return;

    const currentP = participants[activeTurnIdx];
    if (options.localPlayerId && currentP?.playerId !== options.localPlayerId) {
      denyTap(card, `還沒輪到你，等 ${currentP?.name ?? '對手'} 翻完`);
    } else if (inMemorizePhase) {
      denyTap(card, '記憶階段，先記住牌面位置！');
    } else if (!currentP || currentP.controlType !== 'human') {
      denyTap(card, `還沒輪到你，等 ${currentP?.name ?? '對手'} 翻完`);
    } else if (resolveWaitTimer > 0) {
      denyTap(card, '等這兩張牌判定完！');
    } else if (card.matched) {
      denyTap(card, '這張已經配對成功了！');
    } else if (card.faceUp) {
      denyTap(card, '這張已經翻開了，選另一張！');
    } else {
      callbacks.onCardTap?.(idx);
      handleSelectCard(card);
    }
  };
  arena.renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown);

  function executeAiPick(): void {
    const currentP = participants[activeTurnIdx];
    if (!currentP || currentP.controlType !== 'ai') return;

    const hidden = cards.filter((c) => !c.matched && !c.faceUp);
    if (hidden.length === 0) return;

    const memory = aiMemories.get(currentP.playerId) ?? new Map<number, CardSymbolId>();
    const memChance =
      currentP.aiDifficulty === 'hard'
        ? 0.95
        : currentP.aiDifficulty === 'normal'
          ? 0.8
          : 0.55;

    if (!firstPick) {
      // Check if AI remembers any matching pair
      if (Math.random() < memChance) {
        const seenBySym = new Map<CardSymbolId, Card3D[]>();
        for (const c of hidden) {
          const rem = memory.get(c.index);
          if (rem) {
            const list = seenBySym.get(rem) ?? [];
            list.push(c);
            seenBySym.set(rem, list);
          }
        }
        for (const list of seenBySym.values()) {
          if (list.length >= 2) {
            handleSelectCard(list[0]);
            return;
          }
        }
      }
      const randCard = hidden[Math.floor(Math.random() * hidden.length)];
      handleSelectCard(randCard);
    } else if (!secondPick) {
      if (Math.random() < memChance) {
        const matchCandidate = hidden.find(
          (c) => c.index !== firstPick!.index && memory.get(c.index) === firstPick!.symbol.id,
        );
        if (matchCandidate) {
          handleSelectCard(matchCandidate);
          return;
        }
      }
      const randCard = hidden[Math.floor(Math.random() * hidden.length)];
      handleSelectCard(randCard);
    }
  }

  function finishGame(): void {
    if (finished) return;
    finished = true;
    running = false;
    callbacks.onHudUpdate({
      timeRemainingSec: Math.ceil(Math.max(0, totalTimeLeft)),
      scores: { ...scores },
      activeTurnPlayerId: null,
      memoryTargetIconId: null,
      statusTag: matchedPairs >= PAIR_COUNT ? '全部配對完成！' : '時間到！',
    });
    const results: MinigameScoreEntry[] = participants.map((p) => ({
      playerId: p.playerId,
      score: scores[p.playerId] ?? 0,
    }));
    callbacks.onFinish(results);
  }

  arena.startLoop((elapsed, dt) => {
    if (finished) return;

    if (hintTagTimer > 0) {
      hintTagTimer -= dt;
      if (hintTagTimer <= 0) hintTag = null;
    }
    // Smooth card flip animations + tap feedback (pop / mismatch shake)
    for (const c of cards) {
      c.currentFlipRad += (c.targetFlipRad - c.currentFlipRad) * Math.min(1, 14 * dt);
      c.pivot.rotation.z = c.currentFlipRad;
      const lift = Math.sin(Math.min(Math.PI, Math.abs(c.targetFlipRad - c.currentFlipRad))) * 0.45;
      c.pivot.position.y = (c.matched ? 0.08 : 0.15) + lift;
      if (c.popTimer > 0) {
        c.popTimer -= dt;
        const k = Math.max(0, c.popTimer / 0.3);
        c.pivot.scale.setScalar(1 + Math.sin((1 - k) * Math.PI) * 0.16);
      } else {
        c.pivot.scale.setScalar(1);
      }
      if (c.shakeTimer > 0) {
        c.shakeTimer -= dt;
        c.pivot.position.x = c.baseX + Math.sin(elapsed * 44 + c.index) * 0.07 * Math.max(0, c.shakeTimer / 0.45);
      } else {
        c.pivot.position.x = c.baseX;
      }
      if (c.denyTimer > 0) c.denyTimer -= dt;
    }

    // State rings: gold = matched, player colour = current pick,
    // red = mismatch being shown before flipping back.
    const activeColor = participants[activeTurnIdx]?.colorHex ?? '#FFD21F';
    for (const c of cards) {
      if (c.denyTimer > 0) {
        c.ringMat.color.set('#94A3B8');
        c.ringMat.opacity = 0.35 + 0.55 * Math.abs(Math.sin(elapsed * 28));
      } else if (c.matched) {
        c.ringMat.color.set('#FFD21F');
        c.ringMat.opacity = 0.55 + 0.3 * Math.sin(elapsed * 5 + c.index);
      } else if (resolveWaitTimer > 0 && (c === firstPick || c === secondPick)) {
        const isMatch = firstPick && secondPick && firstPick.symbol.id === secondPick.symbol.id;
        c.ringMat.color.set(isMatch ? '#22C55E' : '#EF4444');
        c.ringMat.opacity = 0.9;
      } else if (c === firstPick) {
        c.ringMat.color.set(activeColor);
        c.ringMat.opacity = 0.85;
      } else {
        c.ringMat.opacity = 0;
      }
    }
    // Active player bounces so whose turn it is reads without the HUD.
    actors.forEach((a, i) => {
      const isActive = running && !inMemorizePhase && i === activeTurnIdx;
      a.group.position.y = isActive ? Math.abs(Math.sin(elapsed * 6)) * 0.14 : 0;
    });

    if (!running) return;

    totalTimeLeft = Math.max(0, totalTimeLeft - dt);

    if (inMemorizePhase) {
      memorizationTimer -= dt;
      statusTag = `記憶全部牌面 (${Math.ceil(memorizationTimer)}s)`;
      if (memorizationTimer <= 0) {
        inMemorizePhase = false;
        turnTimer = TURN_SECONDS;
        cards.forEach((c) => flipCardDown(c));
        pickNextLuckyTarget();
        statusTag = `幸運圖案「${luckyTarget.label}」+3分`;
        audioManager.play('confirm');
      }
    } else if (resolveWaitTimer > 0) {
      resolveWaitTimer -= dt;
      if (resolveWaitTimer <= 0 && firstPick && secondPick) {
        const currentP = participants[activeTurnIdx];
        const currentActor = actors[activeTurnIdx];
        if (firstPick.symbol.id === secondPick.symbol.id) {
          firstPick.matched = true;
          secondPick.matched = true;
          matchedPairs += 1;
          const pts = firstPick.symbol.id === luckyTarget.id ? 3 : 2;
          scores[currentP.playerId] = (scores[currentP.playerId] ?? 0) + pts;
          statusTag = `${currentP.name} 配對成功 +${pts}！`;
          audioManager.play(pts === 3 ? 'star' : 'celebrate');
          if (currentActor) arena.setActorAnimation(currentActor, 'celebrate');
          firstPick.popTimer = 0.3;
          secondPick.popTimer = 0.3;
          arena.spawnBurst(firstPick.pivot.position.clone().add(new THREE.Vector3(0, 0.5, 0)), '#FFD21F', 12);
          arena.spawnBurst(secondPick.pivot.position.clone().add(new THREE.Vector3(0, 0.5, 0)), '#FFD21F', 12);
          arena.emitEffect('sparkle', firstPick.pivot.position.clone().add(new THREE.Vector3(0, 0.5, 0)), '#FFD21F');

          firstPick = null;
          secondPick = null;

          if (matchedPairs >= PAIR_COUNT) {
            finishGame();
            return;
          }
          advanceTurn();
        } else {
          // Mismatch used to resolve silently; now it shakes + sounds.
          firstPick.shakeTimer = 0.45;
          secondPick.shakeTimer = 0.45;
          audioManager.play('coin-loss');
          arena.spawnBurst(firstPick.pivot.position.clone().add(new THREE.Vector3(0, 0.4, 0)), '#94A3B8', 5);
          arena.spawnBurst(secondPick.pivot.position.clone().add(new THREE.Vector3(0, 0.4, 0)), '#94A3B8', 5);
          flipCardDown(firstPick);
          flipCardDown(secondPick);
          firstPick = null;
          secondPick = null;
          statusTag = '沒有配對成功，換下一位！';
          if (currentActor) arena.setActorAnimation(currentActor, 'idle');
          advanceTurn();
        }
      }
    } else {
      const currentP = participants[activeTurnIdx];
      turnTimer -= dt;
      if (turnTimer <= 0 && totalTimeLeft > 0) {
        if (firstPick) flipCardDown(firstPick);
        firstPick = null;
        secondPick = null;
        statusTag = `${currentP.name} 超時，換下一位！`;
        audioManager.play('fall');
        advanceTurn();
      } else {
        statusTag = `輪到 ${currentP.name} · 幸運「${luckyTarget.label}」+3 · ${Math.ceil(Math.max(0, turnTimer))}s`;
        if (currentP.controlType === 'ai') {
          aiThinkTimer -= dt;
          if (aiThinkTimer <= 0) {
            executeAiPick();
            aiThinkTimer = 0.55;
          }
        }
      }
    }

    if (elapsed - lastHudEmit > 0.1 || totalTimeLeft <= 0) {
      lastHudEmit = elapsed;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(totalTimeLeft),
        scores: { ...scores },
        activeTurnPlayerId: participants[activeTurnIdx]?.playerId ?? null,
        memoryTargetIconId: inMemorizePhase ? null : luckyTarget.id,
        statusTag: hintTag ?? statusTag,
      });
    }

    // A pair flipped just before time-up still gets resolved and scored.
    if (totalTimeLeft <= 0 && resolveWaitTimer <= 0 && !inMemorizePhase) {
      finishGame();
    }
  });

  return {
    startPlay: () => {
      running = true;
      callbacks.onHudUpdate({
        timeRemainingSec: GAME_SECONDS,
        scores: { ...scores },
        activeTurnPlayerId: participants[activeTurnIdx]?.playerId ?? null,
        statusTag: `記憶全部牌面 (${MEMORIZE_SECONDS}s)`,
      });
    },
    resumeAfterHandoff: () => {},
    tapCard: (cardIndex: number, playerId?: string) => {
      // Remote (online guest) tap applied on the host's authoritative scene.
      if (!running || finished || inMemorizePhase) return;
      const currentP = participants[activeTurnIdx];
      if (!currentP || currentP.controlType !== 'human') return;
      if (playerId && currentP.playerId !== playerId) return;
      const card = cards[cardIndex];
      if (card) handleSelectCard(card);
    },
    setHumanInput: () => {
      // Uses direct 3D card pointer raycasting
    },
    dispose: () => {
      finished = true;
      arena.renderer.domElement.removeEventListener('pointerdown', onCanvasPointerDown);
      arena.dispose();
    },
  };
}
