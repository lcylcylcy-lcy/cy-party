import * as THREE from 'three';
import type { MinigameSceneFactory } from '../core/types';
import type { MinigameActor } from '../scenes/MinigameArenaBase';
import { box, cone, cyl, mat, sphere, star, torus } from '../scenes/DecorKit';
import {
  audioManager, createAdGame, makeLabelSprite, stationLayout, type AdContext,
} from './shared';

/**
 * 拉針救寶 — 還原廣告原版「拔栓」剖面玩法，每位玩家一座自己的透明剖面塔。
 * 操作：手指直接劃過針就拔掉（不用搖桿、不用選針按鈕）。
 * 謎題每輪程序生成：欄數／高度／形狀都不同，還有跨兩欄的橋針。
 * 內容掉下來會跟下面那格互動，所以順序要想：
 *   水掉到岩漿／炸彈 → 中和 +3；岩漿掉到炸彈 → 中和 +3
 *   水掉到寶藏 → 寶藏變護盾寶藏，之後擋下一次危險
 *   危險掉到寶藏／寶藏掉到危險 → 寶藏被毀
 *   危險直接掉到角色 → -3 暈眩（有水護盾可擋）
 * 全部內容清完才進下一輪，不能只刷下面的寶藏把危險留在上面。
 */

type ContentKind = 'coin' | 'gem' | 'lava' | 'bomb' | 'water';

const KIND_META: Record<ContentKind, { label: string; bg: string; fg: string; points: number }> = {
  coin: { label: '金幣', bg: '#FFB800', fg: '#5C3800', points: 4 },
  gem: { label: '寶石', bg: '#FF2E8F', fg: '#FFFFFF', points: 7 },
  lava: { label: '岩漿', bg: '#E63B12', fg: '#FFFFFF', points: -3 },
  bomb: { label: '炸彈', bg: '#23262F', fg: '#FFFFFF', points: -3 },
  water: { label: '水', bg: '#0EA5E9', fg: '#FFFFFF', points: 1 },
};

const isTreasure = (k: ContentKind) => k === 'coin' || k === 'gem';
const isHazard = (k: ContentKind) => k === 'lava' || k === 'bomb';

const BASE_Y = 0.55;
const HERO_Y = BASE_Y + 0.75;
const LEVEL_Y = [2.45, 3.95, 5.45];
const TOP_Y = 6.35;
type PuzzleShape = 'funnel' | 'stairs' | 'chute' | 'twin';
const SHAPES: PuzzleShape[] = ['funnel','stairs','chute','twin'];

/** Column motifs (bottom→top). Every hazard shares its column with a
 *  neutraliser, so a perfect clear is always possible with the right order. */
const MOTIFS: Record<number, ContentKind[][]> = {
  2: [
    ['water', 'lava'], ['lava', 'water'], ['coin', 'gem'],
    ['water', 'bomb'], ['bomb', 'water'], ['coin', 'water'],
    ['gem', 'water'], ['water', 'coin'],
  ],
  3: [
    ['water', 'lava', 'coin'], ['coin', 'water', 'bomb'],
    ['bomb', 'water', 'gem'], ['gem', 'bomb', 'water'],
    ['water', 'bomb', 'coin'], ['lava', 'water', 'gem'],
    ['coin', 'lava', 'water'], ['water', 'coin', 'lava'],
    ['coin', 'gem', 'water'], ['water', 'gem', 'bomb'],
  ],
  4: [
    ['water', 'lava', 'coin', 'gem'], ['coin', 'water', 'bomb', 'gem'],
    ['gem', 'bomb', 'water', 'coin'], ['water', 'coin', 'lava', 'gem'],
    ['bomb', 'water', 'lava', 'water'], ['lava', 'water', 'bomb', 'water'],
    ['coin', 'gem', 'water', 'lava'], ['water', 'bomb', 'coin', 'lava'],
  ],
};

interface Pin {
  cells: Cell[];
  group: THREE.Group;
  barMat: THREE.MeshStandardMaterial;
  handles: THREE.Group[];
  pullDir: number;
  pulled: boolean;
  pullAnim: number;
  barY: number;
  homeX: number;
  x1: number;
  x2: number;
}

interface Cell {
  kind: ContentKind;
  points: number;
  shield: boolean;
  shieldMesh: THREE.Object3D | null;
  col: number;
  level: number;
  colX: number;
  y: number;
  group: THREE.Group;
  state: 'held' | 'falling' | 'done';
  vy: number;
  pin: Pin | null;
}

interface Station {
  actor: MinigameActor;
  x: number;
  width: number;
  round: number;
  dynamic: THREE.Group;
  roundLabel: THREE.Sprite | null;
  cells: Cell[];
  pins: Pin[];
  lockTimer: number;
  transitionTimer: number;
  pendingNext: boolean;
  aiTimer: number;
  celebrate: number;
  heroShield: boolean;
  mistakes: number;
  treasuresTotal: number;
  treasuresGot: number;
  touchPrev: { x: number; y: number } | null;
  touchDown: { x: number; y: number } | null;
  touchMoved: number;
}

export const createPinPullScene: MinigameSceneFactory = (options) => {
  const stations = new Map<string, Station>();
  const layout = stationLayout(options.participants.length);
  const stationX = new Map<string, number>();
  options.participants.forEach((p, i) => stationX.set(p.playerId, layout.xs[i] ?? 0));

  function buildContent(ctx: AdContext, kind: ContentKind, w: number): THREE.Group {
    const { arena } = ctx;
    const g = new THREE.Group();
    if (kind === 'coin') {
      g.add(cone(arena, w * 0.42, 0.55, '#FFC21F', 0, -0.28, -0.08, 16));
      const spots: [number, number][] = [[-0.34, 0.08], [0.05, 0.3], [0.38, 0.02], [-0.12, -0.22], [0.3, -0.3]];
      for (const [ox, oy] of spots) {
        const coin = cyl(arena, 0.27, 0.27, 0.09, '#FFD21F', ox * w * 0.8, oy, 0.22, 18, 0.25);
        coin.rotation.x = Math.PI / 2;
        g.add(coin);
        const inner = cyl(arena, 0.17, 0.17, 0.1, '#FFB800', ox * w * 0.8, oy, 0.23, 18, 0.25);
        inner.rotation.x = Math.PI / 2;
        g.add(inner);
      }
      g.add(star(arena, 0.42, 0.48, 0.3, 0.42, '#FFF3C4'));
    } else if (kind === 'gem') {
      const gem = new THREE.Mesh(
        arena.trackGeometry(new THREE.OctahedronGeometry(0.52)),
        mat(arena, '#FF2E8F', 0.2, { emissive: '#FF2E8F', emissiveIntensity: 0.45 }),
      );
      gem.scale.set(0.85, 1.25, 0.7);
      gem.castShadow = true;
      g.add(gem);
      const small = new THREE.Mesh(
        arena.trackGeometry(new THREE.OctahedronGeometry(0.28)),
        mat(arena, '#00C2FF', 0.2, { emissive: '#00C2FF', emissiveIntensity: 0.4 }),
      );
      small.position.set(-0.48, -0.32, 0.12);
      small.scale.set(0.85, 1.2, 0.7);
      g.add(small);
      g.add(star(arena, 0.45, 0.5, 0.3, 0.5, '#FFE066'));
    } else if (kind === 'lava' || kind === 'water') {
      const lava = kind === 'lava';
      const pool = box(arena, w * 0.92, 0.78, 0.72, lava ? '#C62F0A' : '#0284C7', 0, -0.08, 0, 0.35);
      pool.material = mat(arena, lava ? '#C62F0A' : '#0284C7', 0.3,
        { emissive: lava ? '#E63B12' : '#0EA5E9', emissiveIntensity: lava ? 0.85 : 0.35 });
      g.add(pool);
      const surface = box(arena, w * 0.92, 0.14, 0.74, lava ? '#FFC21F' : '#7DD3FC', 0, 0.36, 0, 0.3);
      surface.material = mat(arena, lava ? '#FFC21F' : '#7DD3FC', 0.3,
        { emissive: lava ? '#FF9A1F' : '#38BDF8', emissiveIntensity: lava ? 0.9 : 0.4 });
      g.add(surface);
      for (const [ox, r] of [[-0.4, 0.14], [0.05, 0.18], [0.42, 0.12]] as const) {
        const bubble = sphere(arena, r, lava ? '#FF8A3D' : '#BAE6FD', ox * w * 0.8, 0.42, 0.42, 0.3);
        bubble.material = mat(arena, lava ? '#FF8A3D' : '#BAE6FD', 0.3,
          { emissive: lava ? '#FF5A1F' : '#38BDF8', emissiveIntensity: 0.7 });
        g.add(bubble);
      }
      if (lava) {
        const flame = cone(arena, 0.2, 0.55, '#FF8A3D', -0.15, 0.62, 0.42, 8);
        flame.material = mat(arena, '#FF8A3D', 0.3, { emissive: '#FF5A1F', emissiveIntensity: 0.9 });
        g.add(flame);
      } else {
        const drop = cone(arena, 0.2, 0.55, '#38BDF8', -0.15, 0.66, 0.42, 10);
        drop.material = mat(arena, '#38BDF8', 0.25, { emissive: '#0EA5E9', emissiveIntensity: 0.6 });
        g.add(drop);
      }
    } else {
      g.add(sphere(arena, 0.46, '#23262F', 0, -0.05, 0.05, 0.35));
      g.add(sphere(arena, 0.14, '#FFFFFF', -0.16, 0.16, 0.42, 0.3));
      g.add(cyl(arena, 0.11, 0.15, 0.24, '#5B6472', 0, 0.48, 0.05, 10, 0.4));
      const fuse = cyl(arena, 0.035, 0.035, 0.4, '#B45309', 0.14, 0.72, 0.05, 6, 0.6);
      fuse.rotation.z = -0.6;
      g.add(fuse);
      g.add(star(arena, 0.3, 0.92, 0.1, 0.44, '#FF8A3D'));
      const band = torus(arena, 0.46, 0.07, '#FF2E54', 0, -0.05, 0.05);
      band.rotation.x = Math.PI / 2.4;
      g.add(band);
    }
    const meta = KIND_META[kind];
    const label = makeLabelSprite(arena, meta.label, meta.bg, meta.fg, 1.02);
    label.position.set(0, -0.18, 0.95);
    g.add(label);
    return g;
  }

  /** Sparse procedural puzzle: only 2 columns, 2-3 high, shape varies. */
  function generateColumns(ctx: AdContext, round: number): { stack: ContentKind[]; offset: number }[] {
    const rng = ctx.rng;
    const cols = 2;
    const heights = [2, 2];
    // One side may grow to 3 from round 2; never a dense 3x4 wall.
    if (round >= 2) heights[Math.floor(rng()*2)] = rng() < 0.75 ? 3 : 2;
    if (round >= 4 && heights.includes(3) && rng() < 0.35) heights[1-heights.indexOf(3)] = 3;
    const columns = heights.map((h) => {
      const pool = MOTIFS[h];
      const stack = [...pool[Math.floor(rng() * pool.length)]];
      for (let i=0;i<stack.length;i++) if (stack[i]==='coin' && rng()<0.3) stack[i]='gem';
      return { stack, offset: 0 };
    });
    const flat = columns.flatMap((c)=>c.stack);
    if (flat.filter(isTreasure).length < 2) columns[0].stack[0]='coin';
    if (!flat.some(isHazard)) columns[1].stack = ['water','lava',...columns[1].stack.slice(2)];
    if (rng()<0.5) columns.reverse();
    return columns;
  }

  function buildPuzzle(ctx: AdContext, st: Station): void {
    const { arena } = ctx;
    arena.scene.remove(st.dynamic);
    st.dynamic = new THREE.Group();
    arena.scene.add(st.dynamic);
    st.cells = [];
    st.pins = [];
    st.lockTimer = 0;
    st.pendingNext = false;
    st.mistakes = 0;
    st.treasuresGot = 0;
    st.heroShield = false;

    const columns = generateColumns(ctx, st.round);
    const cols = columns.length;
    const colW = st.width / cols;
    const scale = THREE.MathUtils.clamp(colW / 2.1, 0.62, 0.92);
    const color = st.actor.participant.colorHex;
    const shape = SHAPES[Math.floor(ctx.rng()*SHAPES.length)];
    const dir = ctx.rng()<0.5?-1:1;
    const posFor = (ci:number, level:number) => {
      const baseX = st.x - st.width/2 + colW*(ci+0.5);
      let x=baseX, y=LEVEL_Y[level];
      if (shape==='funnel') x = st.x + (baseX-st.x)*(0.62+0.2*level);
      if (shape==='stairs') { x += dir*(level-1)*0.2; y += (ci=== (dir>0?1:0)?0.38:-0.05); }
      if (shape==='chute') x += dir*(level-1)*0.34;
      if (shape==='twin') x = st.x + (baseX-st.x)*1.12;
      return {x,y};
    };
    // Shape outline rails (slanted/stepped), not a rectangular cage.
    const beam=(x1:number,y1:number,x2:number,y2:number)=>{
      const len=Math.hypot(x2-x1,y2-y1);
      const m=box(arena,len,0.11,0.11,color,(x1+x2)/2,(y1+y2)/2,0.55,0.4);
      m.rotation.z=Math.atan2(y2-y1,x2-x1); m.castShadow=false; st.dynamic.add(m);
    };
    const edge=(side:number,level:number)=>{ const c=posFor(side<0?0:1,level); return {x:c.x+side*colW*0.52,y:c.y-0.72}; };
    for (const side of [-1,1]) {
      let prev={x:st.x+side*st.width*0.34,y:BASE_Y+0.15};
      for(let l=0;l<3;l++){ const pt=edge(side,l); beam(prev.x,prev.y,pt.x,pt.y); prev=pt; }
      beam(prev.x,prev.y,prev.x+ (shape==='funnel'?side*0.35:0), TOP_Y);
    }
    if(shape==='stairs'){ beam(st.x-0.1,LEVEL_Y[0]-0.75,st.x-0.1,LEVEL_Y[1]-0.75); beam(st.x-0.1,LEVEL_Y[1]-0.75,st.x+dir*0.45,LEVEL_Y[1]-0.75); }
    if(shape==='twin'){ beam(st.x,BASE_Y+0.2,st.x,TOP_Y-0.4); }

    const cellGrid = new Map<string, Cell>();
    columns.forEach(({ stack, offset }, ci) => {
      stack.forEach((kind, i) => {
        const level = offset + i;
        const { x: colX, y: cellY } = posFor(ci, level);
        const group = buildContent(ctx, kind, colW);
        group.scale.setScalar(scale);
        group.position.set(colX, cellY, 0);
        st.dynamic.add(group);
        const cell: Cell = {
          kind, points: KIND_META[kind].points, shield: false, shieldMesh: null,
          col: ci, level, colX, y: cellY, group, state: 'held', vy: 0, pin: null,
        };
        st.cells.push(cell);
        cellGrid.set(`${ci}:${level}`, cell);
      });
    });
    st.treasuresTotal = st.cells.filter((c) => isTreasure(c.kind)).length;

    // Pins: one per cell, plus occasionally a bridge pin spanning two
    // adjacent same-level cells (pulling it drops both at once).
    const bridged = new Set<Cell>();
    const makePin = (cells: Cell[]): Pin => {
      const level = cells[0].level;
      const barY = cells[0].y - 0.62 * scale - 0.08;
      const leftX = Math.min(...cells.map((c) => c.colX)) - colW / 2;
      const rightX = Math.max(...cells.map((c) => c.colX)) + colW / 2;
      const centerX = (leftX + rightX) / 2;
      const span = rightX - leftX;
      const pinGroup = new THREE.Group();
      const barMat = arena.trackMaterial(new THREE.MeshStandardMaterial({
        color: '#7E93AC', roughness: 0.3, metalness: 0.35,
        emissive: '#FFD21F', emissiveIntensity: 0.12,
      }));
      const bar = new THREE.Mesh(
        arena.trackGeometry(new THREE.CylinderGeometry(0.12, 0.12, span + 0.7, 12)),
        barMat,
      );
      bar.rotation.z = Math.PI / 2;
      bar.castShadow = true;
      pinGroup.add(bar);
      const handles: THREE.Group[] = [];
      const handleAt = (hx: number, kind: ContentKind) => {
        const handle = new THREE.Group();
        const ringColor = isTreasure(kind) ? '#FFB800' : kind === 'water' ? '#0EA5E9' : '#FF2E54';
        handle.add(torus(arena, 0.3, 0.1, ringColor, 0, 0, 0));
        handle.add(sphere(arena, 0.14, '#FFFFFF', 0, 0, 0.05, 0.3));
        handle.position.set(hx, 0, 0.12);
        pinGroup.add(handle);
        handles.push(handle);
      };
      if (cells.length === 1) {
        const dir = cells[0].col < cols / 2 ? -1 : 1;
        handleAt(dir * (span / 2 + 0.4), cells[0].kind);
        pinGroup.position.set(centerX, barY, 0.18);
        const pin: Pin = {
          cells, group: pinGroup, barMat, handles, pullDir: dir,
          pulled: false, pullAnim: 0, barY, homeX: centerX,
          x1: centerX - span / 2 - 0.35, x2: centerX + span / 2 + 0.35,
        };
        cells[0].pin = pin;
        st.dynamic.add(pinGroup);
        st.pins.push(pin);
        return pin;
      }
      handleAt(-(span / 2 + 0.4), cells[0].kind);
      handleAt(span / 2 + 0.4, cells[cells.length - 1].kind);
      pinGroup.position.set(centerX, barY, 0.18);
      const pin: Pin = {
        cells, group: pinGroup, barMat, handles, pullDir: 1,
        pulled: false, pullAnim: 0, barY, homeX: centerX,
        x1: centerX - span / 2 - 0.35, x2: centerX + span / 2 + 0.35,
      };
      cells.forEach((c) => { c.pin = pin; });
      st.dynamic.add(pinGroup);
      st.pins.push(pin);
      return pin;
    };

    if (st.round >= 3 && cols >= 2 && ctx.rng() < 0.3) {
      const candidates: [Cell, Cell][] = [];
      for (let ci = 0; ci < cols - 1; ci++) {
        for (let level = 0; level < 3; level++) {
          const a = cellGrid.get(`${ci}:${level}`);
          const b = cellGrid.get(`${ci + 1}:${level}`);
          if (a && b && !(isHazard(a.kind) && isHazard(b.kind))) candidates.push([a, b]);
        }
      }
      if (candidates.length > 0) {
        const [a, b] = candidates[Math.floor(ctx.rng() * candidates.length)];
        bridged.add(a);
        bridged.add(b);
        makePin([a, b]);
      }
    }
    for (const cell of st.cells) {
      if (!bridged.has(cell)) makePin([cell]);
    }

    if (st.roundLabel) arena.scene.remove(st.roundLabel);
    st.roundLabel = makeLabelSprite(
      arena, `${st.actor.participant.name} · 第${st.round}輪`,
      st.actor.participant.colorHex, '#FFFFFF', 1.9,
    );
    st.roundLabel.position.set(st.x, 0.3, 1.05);
    arena.scene.add(st.roundLabel);
  }

  function buildStationFrame(ctx: AdContext, st: Station): void {
    const { arena } = ctx;
    const color = st.actor.participant.colorHex;
    const w = st.width;
    arena.scene.add(box(arena, w + 0.5, 0.5, 1.7, color, st.x, 0.3, 0, 0.45));
    arena.scene.add(box(arena, w + 0.2, 0.14, 1.45, '#FFFFFF', st.x, BASE_Y - 0.02, 0, 0.5));
    const back = new THREE.Mesh(
      arena.trackGeometry(new THREE.BoxGeometry(w*0.92, TOP_Y - BASE_Y, 0.08)),
      arena.trackMaterial(new THREE.MeshBasicMaterial({
        color: '#EAF6FF', transparent: true, opacity: 0.16, depthWrite: false,
      })),
    );
    back.position.set(st.x, (TOP_Y + BASE_Y) / 2, -0.55);
    arena.scene.add(back);
  }

  function removePinVisual(pin: Pin): void {
    if (pin.pulled) return;
    pin.pulled = true;
    pin.pullAnim = 0.35;
  }

  function pullPin(ctx: AdContext, st: Station, pin: Pin): boolean {
    if (pin.pulled || st.pendingNext || st.lockTimer > 0 || st.actor.stunTimer > 0) return false;
    removePinVisual(pin);
    st.lockTimer = Math.max(st.lockTimer, 0.75);
    audioManager.play('switch');
    ctx.feedback.success(st.actor);
    for (const cell of pin.cells) {
      if (cell.state === 'held') {
        cell.state = 'falling';
        cell.vy = 0;
      }
    }
    return true;
  }

  /** A cell took another cell's place: its pin becomes live again. */
  function reusePin(pin: Pin | null, cell: Cell): void {
    if (!pin) return;
    pin.cells = [cell];
    pin.pulled = false;
    pin.pullAnim = 0;
    pin.group.visible = true;
    pin.group.position.x = pin.homeX;
    cell.pin = pin;
  }

  function setShield(ctx: AdContext, cell: Cell): void {
    if (cell.shield) return;
    cell.shield = true;
    const ring = torus(ctx.arena, 0.72, 0.07, '#38BDF8', 0, 0, 0.55);
    ring.material = mat(ctx.arena, '#38BDF8', 0.25, { emissive: '#0EA5E9', emissiveIntensity: 0.7 });
    cell.group.add(ring);
    cell.shieldMesh = ring;
  }

  function finishCell(ctx: AdContext, st: Station, cell: Cell): void {
    cell.state = 'done';
    cell.group.visible = false;
    // An emptied pin slides away by itself; no pointless pulls.
    if (cell.pin && cell.pin.cells.every((c) => c.state === 'done')) {
      removePinVisual(cell.pin);
    }
    checkRoundClear(ctx, st);
  }

  function checkRoundClear(ctx: AdContext, st: Station): void {
    if (st.pendingNext) return;
    if (!st.cells.every((c) => c.state === 'done')) return;
    const perfect = st.mistakes === 0 && st.treasuresGot >= st.treasuresTotal;
    const bonus = perfect ? 3 : 1;
    ctx.addScore(st.actor, bonus);
    st.celebrate = 0.9;
    st.pendingNext = true;
    st.transitionTimer = 1.15;
    ctx.setStatus(
      perfect
        ? `🎉 ${st.actor.participant.name} 完美清完第${st.round}輪！獎勵 +3`
        : `✅ ${st.actor.participant.name} 清完第${st.round}輪 +1`,
      1.7,
    );
    audioManager.play('item');
  }

  function burstAt(ctx: AdContext, st: Station, cell: Cell, color: string, n = 18): void {
    ctx.arena.spawnBurst(
      new THREE.Vector3(cell.group.position.x, cell.group.position.y, 0.5), color, n,
    );
    void st;
  }

  /** Falling cell lands on the held cell below it: order matters here. */
  function interact(ctx: AdContext, st: Station, falling: Cell, target: Cell): void {
    const pos = new THREE.Vector3(target.colX, target.y + 0.5, 0.5);
    const neutralPair =
      (isHazard(falling.kind) && target.kind === 'water') ||
      (falling.kind === 'water' && isHazard(target.kind)) ||
      (falling.kind === 'lava' && target.kind === 'bomb') ||
      (falling.kind === 'bomb' && target.kind === 'lava');
    if (neutralPair) {
      ctx.addScore(st.actor, 3);
      burstAt(ctx, st, target, '#7DD3FC', 24);
      ctx.arena.emitEffect('mg-score', pos, st.actor.participant.colorHex);
      audioManager.play('score');
      ctx.setStatus(`💧 ${st.actor.participant.name} 中和成功 +3！`, 1.5);
      finishCell(ctx, st, falling);
      finishCell(ctx, st, target);
      return;
    }
    if (isHazard(falling.kind) && isTreasure(target.kind)) {
      if (target.shield) {
        target.shield = false;
        if (target.shieldMesh) target.shieldMesh.visible = false;
        ctx.addScore(st.actor, 2);
        burstAt(ctx, st, target, '#38BDF8', 20);
        audioManager.play('score');
        ctx.setStatus(`🛡️ 護盾寶藏擋下危險 +2！`, 1.5);
        finishCell(ctx, st, falling);
        return;
      }
      st.mistakes += 1;
      burstAt(ctx, st, target, '#FF5A1F', 22);
      audioManager.play('hit');
      ctx.setStatus(`💥 危險砸毀了${KIND_META[target.kind].label}！`, 1.5);
      // The hazard takes the treasure's place and still has to be dealt with.
      const pin = target.pin;
      target.pin = null;
      finishCell(ctx, st, target);
      falling.state = 'held';
      falling.level = target.level;
      reusePin(pin, falling);
      falling.group.position.set(target.colX, target.y, 0); falling.y = target.y; falling.colX = target.colX;
      falling.group.rotation.z = 0;
      return;
    }
    if (isTreasure(falling.kind) && isHazard(target.kind)) {
      st.mistakes += 1;
      burstAt(ctx, st, target, '#FF5A1F', 20);
      audioManager.play('hit');
      ctx.setStatus(`💥 ${KIND_META[falling.kind].label}掉進危險裡毀了！`, 1.5);
      finishCell(ctx, st, falling);
      return;
    }
    // Friendly merge: treasure/water stack together.
    if (falling.kind === 'water' && isTreasure(target.kind)) {
      setShield(ctx, target);
      target.points += 1;
      burstAt(ctx, st, target, '#38BDF8', 14);
      ctx.setStatus('🛡️ 寶藏變護盾寶藏了！', 1.3);
      finishCell(ctx, st, falling);
      return;
    }
    if (isTreasure(falling.kind) && target.kind === 'water') {
      // Treasure takes the water's place, shielded.
      const pin = target.pin;
      target.pin = null;
      finishCell(ctx, st, target);
      falling.state = 'held';
      falling.level = target.level;
      reusePin(pin, falling);
      falling.points += 1;
      setShield(ctx, falling);
      falling.group.position.set(target.colX, target.y, 0); falling.y = target.y; falling.colX = target.colX;
      falling.group.rotation.z = 0;
      ctx.setStatus('🛡️ 寶藏變護盾寶藏了！', 1.3);
      return;
    }
    // Same-family merge (treasure+treasure, water+water, hazard+hazard).
    target.points += falling.points;
    target.group.scale.multiplyScalar(1.07);
    burstAt(ctx, st, target, '#FFD21F', 12);
    finishCell(ctx, st, falling);
  }

  function resolveAtHero(ctx: AdContext, st: Station, cell: Cell): void {
    const pos = new THREE.Vector3(st.x, HERO_Y + 0.7, 0.4);
    if (isTreasure(cell.kind)) {
      ctx.addScore(st.actor, cell.points);
      st.treasuresGot += 1;
      ctx.arena.spawnBurst(pos, cell.kind === 'gem' ? '#FF2E8F' : '#FFC21F', 20);
      ctx.arena.emitEffect('mg-score', pos, st.actor.participant.colorHex);
      audioManager.play(cell.kind === 'gem' ? 'star' : 'score');
      if (st.actor.participant.controlType === 'human') {
        ctx.setStatus(`${KIND_META[cell.kind].label}掉下來了 +${cell.points}！`, 1.3);
      }
    } else if (cell.kind === 'water') {
      ctx.addScore(st.actor, cell.points);
      st.heroShield = true;
      ctx.arena.spawnBurst(pos, '#38BDF8', 18);
      audioManager.play('item');
      ctx.setStatus(`💧 ${st.actor.participant.name} 拿到水護盾 +${cell.points}！`, 1.4);
    } else if (st.heroShield) {
      st.heroShield = false;
      ctx.addScore(st.actor, 2);
      ctx.arena.spawnBurst(pos, '#38BDF8', 22);
      audioManager.play('score');
      ctx.setStatus(`🛡️ 水護盾擋下${KIND_META[cell.kind].label} +2！`, 1.5);
    } else {
      ctx.addScore(st.actor, KIND_META[cell.kind].points);
      st.mistakes += 1;
      ctx.stun(st.actor, 1.1);
      ctx.arena.spawnBurst(pos, cell.kind === 'lava' ? '#FF5A1F' : '#3A4356', 24);
      audioManager.play('hit');
      ctx.setStatus(
        cell.kind === 'lava'
          ? `🌋 ${st.actor.participant.name} 被岩漿燙到！-3`
          : `💣 ${st.actor.participant.name} 被炸彈炸到！-3`,
        1.6,
      );
    }
    finishCell(ctx, st, cell);
  }

  function targetBelow(st: Station, cell: Cell): Cell | null {
    let best: Cell | null = null;
    for (const c of st.cells) {
      if (c === cell || c.col !== cell.col || c.state !== 'held') continue;
      if (c.level < cell.level && (!best || c.level > best.level)) best = c;
    }
    return best;
  }

  /** Heuristic value of pulling a pin, for AI. */
  function pinValue(st: Station, pin: Pin): number {
    let value = 0;
    for (const cell of pin.cells) {
      if (cell.state !== 'held') continue;
      const target = targetBelow(st, cell);
      if (!target) {
        value += isTreasure(cell.kind) ? cell.points
          : cell.kind === 'water' ? 1.5
            : st.heroShield ? 2 : -7;
      } else if (isHazard(cell.kind) && target.kind === 'water') value += 5;
      else if (cell.kind === 'water' && isHazard(target.kind)) value += 5;
      else if ((cell.kind === 'lava' && target.kind === 'bomb')
        || (cell.kind === 'bomb' && target.kind === 'lava')) value += 5;
      else if (isHazard(cell.kind) && isTreasure(target.kind)) value += target.shield ? 4 : -6;
      else if (isTreasure(cell.kind) && isHazard(target.kind)) value += -6;
      else if (cell.kind === 'water' && isTreasure(target.kind)) value += 3;
      else value += 2;
    }
    return value;
  }

  // --- Swipe-to-pull: segment vs projected pin bar, in NDC space. ---
  const projV = new THREE.Vector3();
  function project(ctx: AdContext, x: number, y: number): { x: number; y: number } {
    projV.set(x, y, 0.18).project(ctx.arena.camera);
    return { x: projV.x, y: projV.y };
  }
  function segDist(
    p: { x: number; y: number },
    a: { x: number; y: number },
    b: { x: number; y: number },
    aspect: number,
  ): number {
    const px = p.x * aspect; const py = p.y;
    const ax = a.x * aspect; const ay = a.y;
    const bx = b.x * aspect; const by = b.y;
    const dx = bx - ax; const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq > 0
      ? THREE.MathUtils.clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1)
      : 0;
    return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
  }
  function swipeHitsPin(
    ctx: AdContext,
    pin: Pin,
    from: { x: number; y: number },
    to: { x: number; y: number },
  ): boolean {
    const aspect = ctx.arena.camera.aspect || 1;
    const a = project(ctx, pin.x1, pin.barY);
    const b = project(ctx, pin.x2, pin.barY);
    // Sample along the swipe so a fast slash across the bar still registers.
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
      const p = {
        x: from.x + (to.x - from.x) * (i / steps),
        y: from.y + (to.y - from.y) * (i / steps),
      };
      if (segDist(p, a, b, aspect) < 0.075) return true;
    }
    return false;
  }

  return createAdGame(options, {
    duration: 50,
    skyTop: '#7C3AED',
    skyBottom: '#FFE9F3',
    fogColor: '#D8B4FE',
    floorColor: '#F5E6FF',
    floorStripe: '#E9D5FF',
    camera: { y: 5.4, z: 11.6, lookY: 3.15 },
    stationaryActors: true,
    hideCornerPads: true,
    startTag: '📌 手指劃過針就拔！水可以滅岩漿、拆炸彈',
    objective: (ctx) => {
      if (ctx.timeLeft <= 6) return '⏰ 最後機會！清完這一輪';
      if (ctx.humans.length === 1) {
        const st = stations.get(ctx.humans[0].playerId);
        return `📌 第${st?.round ?? 1}輪 · 劃針拔掉 · 全部清完才下一輪`;
      }
      return '📌 每人一塔 · 先清完先進下一輪';
    },
    spawnFor: (p) => [stationX.get(p.playerId) ?? 0, 0],
    setup: (ctx) => {
      for (const actor of ctx.actors) {
        const st: Station = {
          actor,
          x: stationX.get(actor.participant.playerId) ?? 0,
          width: layout.width,
          round: 1,
          dynamic: new THREE.Group(),
          roundLabel: null,
          cells: [],
          pins: [],
          lockTimer: 0,
          transitionTimer: 0,
          pendingNext: false,
          aiTimer: 0.8 + ctx.rng() * 0.8,
          celebrate: 0,
          heroShield: false,
          mistakes: 0,
          treasuresTotal: 0,
          treasuresGot: 0,
          touchPrev: null,
          touchDown: null,
          touchMoved: 0,
        };
        stations.set(actor.participant.playerId, st);
        buildStationFrame(ctx, st);
        buildPuzzle(ctx, st);
        actor.group.position.set(st.x, BASE_Y + 0.05, 0.1);
        actor.headingYaw = 0;
      }
    },
    steerAi: (ctx, actor, dt) => {
      const st = stations.get(actor.participant.playerId)!;
      if (st.lockTimer > 0 || st.pendingNext || actor.stunTimer > 0) return { mx: 0, mz: 0 };
      st.aiTimer -= dt;
      if (st.aiTimer > 0) return { mx: 0, mz: 0 };
      const diff = actor.participant.aiDifficulty;
      st.aiTimer = diff === 'hard' ? 0.85 + ctx.rng() * 0.45
        : diff === 'normal' ? 1.2 + ctx.rng() * 0.6
          : 1.7 + ctx.rng() * 0.9;
      const open = st.pins.filter((p) => !p.pulled && p.cells.some((c) => c.state === 'held'));
      if (open.length === 0) return { mx: 0, mz: 0 };
      const ranked = [...open].sort((a, b) => pinValue(st, b) - pinValue(st, a));
      const accuracy = diff === 'hard' ? 0.92 : diff === 'normal' ? 0.8 : 0.6;
      const pick = ctx.rng() < accuracy
        ? ranked[0]
        : ranked[Math.floor(ctx.rng() * Math.min(ranked.length, 3))];
      pullPin(ctx, st, pick);
      return { mx: 0, mz: 0 };
    },
    update: (ctx, dt, elapsed) => {
      for (const actor of ctx.actors) {
        const pid = actor.participant.playerId;
        const st = stations.get(pid)!;
        const isHuman = actor.participant.controlType === 'human';

        const bounce = st.celebrate > 0 ? Math.abs(Math.sin(elapsed * 10)) * 0.35 : 0;
        if (st.celebrate > 0) st.celebrate -= dt;
        actor.group.position.set(st.x, BASE_Y + 0.05 + bounce, 0.1);
        actor.headingYaw = 0;
        ctx.setReady(actor, st.lockTimer > 0 || st.pendingNext ? 0.3 : 1);
        if (st.lockTimer > 0) st.lockTimer -= dt;

        // Human: finger swipes across a pin to pull it (tap also works).
        if (isHuman) {
          const stick = ctx.sticks.get(pid) ?? { mx: 10, mz: 10 };
          const touching = Math.abs(stick.mx) <= 1.01 && Math.abs(stick.mz) <= 1.01;
          if (touching) {
            const cur = { x: stick.mx, y: stick.mz };
            if (!st.touchPrev) {
              st.touchDown = cur;
              st.touchMoved = 0;
            } else {
              const moved = Math.hypot(cur.x - st.touchPrev.x, cur.y - st.touchPrev.y);
              st.touchMoved += moved;
              if (moved > 0.035 && !st.pendingNext) {
                for (const pin of st.pins) {
                  if (pin.pulled) continue;
                  if (swipeHitsPin(ctx, pin, st.touchPrev, cur)) {
                    pullPin(ctx, st, pin);
                    break;
                  }
                }
              }
            }
            st.touchPrev = cur;
          } else {
            // Release: a short tap on/near a pin pulls it too.
            if (st.touchPrev && st.touchDown && st.touchMoved < 0.06 && !st.pendingNext) {
              for (const pin of st.pins) {
                if (pin.pulled) continue;
                if (swipeHitsPin(ctx, pin, st.touchDown, st.touchDown)) {
                  pullPin(ctx, st, pin);
                  break;
                }
              }
            }
            st.touchPrev = null;
            st.touchDown = null;
            st.touchMoved = 0;
          }
        }

        // Pin handles pulse so it is obvious they are the thing to slash.
        for (const pin of st.pins) {
          const s = 1.1 + Math.sin(elapsed * 5 + pin.barY) * 0.12;
          pin.handles.forEach((h) => h.scale.setScalar(s));
          pin.barMat.emissiveIntensity = 0.12 + Math.max(0, Math.sin(elapsed * 5 + pin.barY)) * 0.25;
          if (pin.pullAnim > 0) {
            pin.pullAnim -= dt;
            pin.group.position.x += pin.pullDir * dt * 3.6;
            if (pin.pullAnim <= 0) pin.group.visible = false;
          }
        }

        // Falling contents: land on the cell below (interact) or the hero.
        for (const cell of [...st.cells]) {
          if (cell.state !== 'falling') continue;
          cell.vy -= 11 * dt;
          cell.group.position.y += cell.vy * dt;
          { const tx = targetBelow(st, cell)?.colX ?? st.x; cell.group.position.x += (tx-cell.group.position.x)*Math.min(1,dt*5); }
          cell.group.rotation.z += dt * (isTreasure(cell.kind) ? 0.8 : 1.6);
          const target = targetBelow(st, cell);
          if (target && cell.group.position.y <= target.y + 0.92) {
            cell.group.rotation.z = 0;
            interact(ctx, st, cell, target);
          } else if (!target && cell.group.position.y <= HERO_Y + 0.55) {
            cell.group.rotation.z = 0;
            resolveAtHero(ctx, st, cell);
          }
        }

        if (st.pendingNext) {
          st.transitionTimer -= dt;
          if (st.transitionTimer <= 0 && ctx.timeLeft > 1) {
            st.round += 1;
            buildPuzzle(ctx, st);
            ctx.arena.spawnBurst(new THREE.Vector3(st.x, 3.6, 0.5), '#FFD21F', 16);
            if (isHuman) audioManager.play('item');
          }
        }
      }
    },
  });
};
