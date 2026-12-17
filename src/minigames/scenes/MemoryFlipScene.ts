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

type CardSymbolId = 'star' | 'coin' | 'crown' | 'heart' | 'clover' | 'candy';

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
];

interface Card3D {
  index: number;
  symbol: SymbolMeta;
  pivot: THREE.Group;
  hitMesh: THREE.Mesh;
  faceUp: boolean;
  matched: boolean;
  targetFlipRad: number;
  currentFlipRad: number;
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
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#2D8CFF',
    skyBottom: '#FFF1D6',
    fogColor: '#98D9FF',
    fov: 44,
  });

  // Candy Card Table
  const tableGeo = arena.trackGeometry(new THREE.BoxGeometry(10.6, 0.55, 7.6));
  const tableMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#FDE68A', roughness: 0.45 }),
  );
  const table = new THREE.Mesh(tableGeo, tableMat);
  table.position.y = -0.28;
  table.receiveShadow = true;
  arena.scene.add(table);

  const clothGeo = arena.trackGeometry(new THREE.BoxGeometry(9.6, 0.08, 6.6));
  const clothMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#0EA5E9', roughness: 0.55 }),
  );
  const cloth = new THREE.Mesh(clothGeo, clothMat);
  cloth.position.y = 0.02;
  cloth.receiveShadow = true;
  arena.scene.add(cloth);

  // Actors standing around back edge of the table cheering
  const spawnCoords: [number, number, number][] = participants.map((_, idx) => {
    const x = (idx - (participants.length - 1) / 2) * 2.3;
    return [x, 0.0, -4.45];
  });
  const actors = arena.spawnActors(participants, spawnCoords, 0.9);
  actors.forEach((a) => {
    a.headingYaw = 0;
  });

  // Build 12 Shuffled 3D Cards (4 cols x 3 rows)
  const deckSymbols = [...CARD_SYMBOLS, ...CARD_SYMBOLS].sort(() => Math.random() - 0.5);
  const backTex = arena.trackTexture(createCardBackTexture());
  const cardBackMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.3 }),
  );
  const cardEdgeMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.25 }),
  );
  const faceMatCache = new Map<CardSymbolId, THREE.MeshStandardMaterial>();
  for (const sym of CARD_SYMBOLS) {
    const tex = arena.trackTexture(createCardFaceTexture(sym));
    faceMatCache.set(
      sym.id,
      arena.trackMaterial(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.28 })),
    );
  }

  const cardGeo = arena.trackGeometry(new THREE.BoxGeometry(1.48, 0.1, 1.82));
  const cards: Card3D[] = [];
  const raycastTargets: THREE.Mesh[] = [];

  for (let i = 0; i < 12; i++) {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x = (col - 1.5) * 1.92;
    const z = (row - 1) * 2.08 + 0.35;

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
    const mesh = new THREE.Mesh(cardGeo, mats);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.cardIndex = i;
    pivot.add(mesh);
    arena.scene.add(pivot);

    raycastTargets.push(mesh);
    cards.push({
      index: i,
      symbol: sym,
      pivot,
      hitMesh: mesh,
      faceUp: true,
      matched: false,
      targetFlipRad: 0,
      currentFlipRad: 0,
    });
  }

  arena.camera.position.set(0, 9.8, 7.6);
  arena.camera.lookAt(0, 0.15, 0.2);

  const scores: Record<string, number> = {};
  participants.forEach((p) => {
    scores[p.playerId] = 0;
  });

  const aiMemory = new Map<number, CardSymbolId>();

  let running = false;
  let finished = false;
  let totalTimeLeft = 45;
  let memorizationTimer = 3.0;
  let inMemorizePhase = true;
  let activeTurnIdx = 0;
  let luckyTarget: SymbolMeta = CARD_SYMBOLS[0];
  let firstPick: Card3D | null = null;
  let secondPick: Card3D | null = null;
  let resolveWaitTimer = 0;
  let aiThinkTimer = 0.85;
  let matchedPairs = 0;
  let lastHudEmit = 0;
  let statusTag: string | null = '記住牌面位置！';

  function pickNextLuckyTarget(): void {
    const remaining = cards.filter((c) => !c.matched);
    if (remaining.length > 0) {
      luckyTarget = remaining[Math.floor(Math.random() * remaining.length)].symbol;
    }
  }

  function rememberCard(card: Card3D): void {
    aiMemory.set(card.index, card.symbol.id);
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
  }

  function handleSelectCard(card: Card3D): void {
    if (card.matched || card.faceUp || resolveWaitTimer > 0) return;

    audioManager.play('tap');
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
    if (!running || inMemorizePhase || finished || resolveWaitTimer > 0) {
      return;
    }
    const currentP = participants[activeTurnIdx];
    if (!currentP || currentP.controlType !== 'human') return;

    const rect = arena.renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointerNdc, arena.camera);
    const hits = raycaster.intersectObjects(raycastTargets, false);
    if (hits.length > 0) {
      const idx = hits[0].object.userData.cardIndex as number;
      const card = cards[idx];
      if (card) {
        handleSelectCard(card);
      }
    }
  };
  arena.renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown);

  function executeAiPick(): void {
    const currentP = participants[activeTurnIdx];
    if (!currentP || currentP.controlType !== 'ai') return;

    const hidden = cards.filter((c) => !c.matched && !c.faceUp);
    if (hidden.length === 0) return;

    const memChance =
      currentP.aiDifficulty === 'hard'
        ? 0.9
        : currentP.aiDifficulty === 'normal'
          ? 0.62
          : 0.35;

    if (!firstPick) {
      // Check if AI remembers any matching pair
      if (Math.random() < memChance) {
        const seenBySym = new Map<CardSymbolId, Card3D[]>();
        for (const c of hidden) {
          const rem = aiMemory.get(c.index);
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
          (c) => c.index !== firstPick!.index && aiMemory.get(c.index) === firstPick!.symbol.id,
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
    const results: MinigameScoreEntry[] = participants.map((p) => ({
      playerId: p.playerId,
      score: scores[p.playerId] ?? 0,
    }));
    callbacks.onFinish(results);
  }

  arena.startLoop((elapsed, dt) => {
    if (finished) return;

    // Smooth card flip animations
    for (const c of cards) {
      c.currentFlipRad += (c.targetFlipRad - c.currentFlipRad) * Math.min(1, 14 * dt);
      c.pivot.rotation.z = c.currentFlipRad;
      const lift = Math.sin(Math.min(Math.PI, Math.abs(c.targetFlipRad - c.currentFlipRad))) * 0.45;
      c.pivot.position.y = (c.matched ? 0.08 : 0.15) + lift;
    }

    if (!running) return;

    totalTimeLeft = Math.max(0, totalTimeLeft - dt);

    if (inMemorizePhase) {
      memorizationTimer -= dt;
      statusTag = `記憶全部牌面 (${Math.ceil(memorizationTimer)}s)`;
      if (memorizationTimer <= 0) {
        inMemorizePhase = false;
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
          arena.spawnBurst(firstPick.pivot.position.clone().add(new THREE.Vector3(0, 0.5, 0)), '#FFD21F', 8);
          arena.spawnBurst(secondPick.pivot.position.clone().add(new THREE.Vector3(0, 0.5, 0)), '#FFD21F', 8);

          firstPick = null;
          secondPick = null;

          if (matchedPairs >= 6) {
            finishGame();
            return;
          }
          advanceTurn();
        } else {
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
      statusTag = `輪到 ${currentP.name} · 幸運「${luckyTarget.label}」+3`;
      if (currentP.controlType === 'ai') {
        aiThinkTimer -= dt;
        if (aiThinkTimer <= 0) {
          executeAiPick();
          aiThinkTimer = 0.55;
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
        statusTag,
      });
    }

    if (totalTimeLeft <= 0) {
      finishGame();
    }
  });

  return {
    startPlay: () => {
      running = true;
      callbacks.onHudUpdate({
        timeRemainingSec: 45,
        scores: { ...scores },
        activeTurnPlayerId: participants[0]?.playerId ?? null,
        statusTag: '記憶全部牌面 (3s)',
      });
    },
    resumeAfterHandoff: () => {},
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
