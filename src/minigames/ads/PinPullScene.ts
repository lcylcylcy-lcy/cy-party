import * as THREE from 'three';
import type { MinigameSceneFactory } from '../core/types';
import type { MinigameActor } from '../scenes/MinigameArenaBase';
import { box, cone, cyl, mat, sphere, star, torus } from '../scenes/DecorKit';
import {
  audioManager, createAdGame, makeLabelSprite, stationLayout, type AdContext,
} from './shared';

/**
 * 拉針救寶 — 還原廣告原版「拔栓救人」剖面玩法：
 * 每位玩家有自己的一座透明剖面塔，看得到金幣／寶石／岩漿／炸彈被針擋住，
 * 角色在塔底等寶藏掉下來。搖桿選針、按鍵拔針：拔寶藏針得分，
 * 拔到岩漿／炸彈針扣分暈眩。一輪一題，誰先拉完誰先進下一輪。
 */

type ContentKind = 'coin' | 'gem' | 'lava' | 'bomb';

const KIND_META: Record<ContentKind, { label: string; bg: string; fg: string; points: number }> = {
  coin: { label: '金幣', bg: '#FFB800', fg: '#5C3800', points: 4 },
  gem: { label: '寶石', bg: '#FF2E8F', fg: '#FFFFFF', points: 7 },
  lava: { label: '岩漿', bg: '#E63B12', fg: '#FFFFFF', points: -3 },
  bomb: { label: '炸彈', bg: '#23262F', fg: '#FFFFFF', points: -3 },
};

const isTreasure = (k: ContentKind) => k === 'coin' || k === 'gem';

/** Puzzle templates: two columns, each a stack bottom→top. Treasure never sits above a hazard. */
const TEMPLATES: { left: ContentKind[]; right: ContentKind[] }[] = [
  { left: ['coin'], right: ['lava'] },
  { left: ['coin', 'lava'], right: ['bomb'] },
  { left: ['gem', 'bomb'], right: ['coin', 'lava'] },
  { left: ['coin', 'gem', 'lava'], right: ['bomb', 'lava'] },
  { left: ['gem', 'lava', 'bomb'], right: ['coin', 'bomb', 'lava'] },
  { left: ['coin', 'bomb', 'lava'], right: ['gem', 'lava', 'bomb'] },
];

const BASE_Y = 0.55;
const HERO_Y = BASE_Y + 0.75;
const ROW_Y = [2.7, 3.95, 5.2];
const TOP_Y = 5.92;

interface Cell {
  kind: ContentKind;
  colX: number;
  row: number;
  group: THREE.Group;
  state: 'held' | 'falling' | 'done';
  vy: number;
}

interface Pin {
  cell: Cell;
  group: THREE.Group;
  barMat: THREE.MeshStandardMaterial;
  handle: THREE.Group;
  arrow: THREE.Group;
  pullDir: number;
  pulled: boolean;
  pullAnim: number;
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
  selected: number;
  selectCd: number;
  lockTimer: number;
  transitionTimer: number;
  pendingNext: boolean;
  aiTimer: number;
  celebrate: number;
}

export const createPinPullScene: MinigameSceneFactory = (options) => {
  const stations = new Map<string, Station>();
  let tapTargets: THREE.Object3D[] = [];
  let ctxRef: AdContext | null = null;

  function refreshTapTargets(): void {
    tapTargets = [...stations.values()].flatMap((st) =>
      st.pins.flatMap((pin, idx) => {
        pin.group.traverse((o) => {
          o.userData.pinTap = { pid: st.actor.participant.playerId, idx };
        });
        return [pin.group];
      }));
  }

  function tryPullByIndex(ctx: AdContext, pid: string, idx: number): boolean {
    const st = stations.get(pid);
    if (!st || st.pendingNext || st.lockTimer > 0 || st.actor.stunTimer > 0) return false;
    const pin = st.pins[idx];
    if (!pin || pin.pulled) return false;
    st.selected = idx;
    ctx.feedback.success(st.actor);
    pullPin(ctx, st, pin);
    return true;
  }
  const layout = stationLayout(options.participants.length);
  const stationX = new Map<string, number>();
  options.participants.forEach((p, i) => stationX.set(p.playerId, layout.xs[i] ?? 0));

  function buildContent(ctx: AdContext, kind: ContentKind, w: number): THREE.Group {
    const { arena } = ctx;
    const g = new THREE.Group();
    if (kind === 'coin') {
      // Pile of big shiny coins facing the camera.
      const pile = cone(arena, w * 0.42, 0.55, '#FFC21F', 0, -0.28, -0.08, 16);
      g.add(pile);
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
    } else if (kind === 'lava') {
      const pool = box(arena, w * 0.92, 0.78, 0.72,
        '#C62F0A', 0, -0.08, 0, 0.35);
      pool.material = mat(arena, '#C62F0A', 0.35, { emissive: '#E63B12', emissiveIntensity: 0.85 });
      g.add(pool);
      const surface = box(arena, w * 0.92, 0.14, 0.74, '#FFC21F', 0, 0.36, 0, 0.3);
      surface.material = mat(arena, '#FFC21F', 0.3, { emissive: '#FF9A1F', emissiveIntensity: 0.9 });
      g.add(surface);
      for (const [ox, r] of [[-0.4, 0.14], [0.05, 0.18], [0.42, 0.12]] as const) {
        const bubble = sphere(arena, r, '#FF8A3D', ox * w * 0.8, 0.42, 0.42, 0.3);
        bubble.material = mat(arena, '#FF8A3D', 0.3, { emissive: '#FF5A1F', emissiveIntensity: 0.8 });
        g.add(bubble);
      }
      const flame = cone(arena, 0.2, 0.55, '#FF8A3D', -0.15, 0.62, 0.42, 8);
      flame.material = mat(arena, '#FF8A3D', 0.3, { emissive: '#FF5A1F', emissiveIntensity: 0.9 });
      g.add(flame);
    } else {
      const body = sphere(arena, 0.46, '#23262F', 0, -0.05, 0.05, 0.35);
      g.add(body);
      g.add(sphere(arena, 0.14, '#FFFFFF', -0.16, 0.16, 0.42, 0.3));
      g.add(cyl(arena, 0.11, 0.15, 0.24, '#5B6472', 0, 0.48, 0.05, 10, 0.4));
      const fuse = cyl(arena, 0.035, 0.035, 0.4, '#B45309', 0.14, 0.72, 0.05, 6, 0.6);
      fuse.rotation.z = -0.6;
      g.add(fuse);
      g.add(star(arena, 0.3, 0.92, 0.1, 0.44, '#FF8A3D'));
      // Red warning band.
      const band = torus(arena, 0.46, 0.07, '#FF2E54', 0, -0.05, 0.05);
      band.rotation.x = Math.PI / 2.4;
      g.add(band);
    }
    // Clear text label so nobody has to guess what is behind the pin.
    const meta = KIND_META[kind];
    const label = makeLabelSprite(arena, meta.label, meta.bg, meta.fg, 1.18);
    label.position.set(0, 0.52, 0.85);
    g.add(label);
    return g;
  }

  function buildPuzzle(ctx: AdContext, st: Station): void {
    const { arena } = ctx;
    arena.scene.remove(st.dynamic);
    st.dynamic = new THREE.Group();
    arena.scene.add(st.dynamic);
    st.cells = [];
    st.pins = [];
    st.selected = 0;
    st.lockTimer = 0;
    st.pendingNext = false;

    const tpl = TEMPLATES[Math.min(st.round - 1, TEMPLATES.length - 1)];
    const mirror = ctx.rng() < 0.5;
    const columns = mirror ? [tpl.right, tpl.left] : [tpl.left, tpl.right];
    const colW = st.width / 2;

    columns.forEach((stack, ci) => {
      const colX = st.x + (ci === 0 ? -colW / 2 : colW / 2);
      const pullDir = ci === 0 ? -1 : 1;
      stack.forEach((kind, i) => {
        const row = 2 - (stack.length - 1) + i;
        const y = ROW_Y[row];
        const group = buildContent(ctx, kind, colW);
        group.position.set(colX, y, 0);
        st.dynamic.add(group);
        const cell: Cell = { kind, colX, row, group, state: 'held', vy: 0 };
        st.cells.push(cell);

        // The pin: thick bar under the content, big red handle ring outside.
        const pinGroup = new THREE.Group();
        const barMat = arena.trackMaterial(new THREE.MeshStandardMaterial({
          color: '#7E93AC', roughness: 0.3, metalness: 0.35,
          emissive: '#FFD21F', emissiveIntensity: 0,
        }));
        const bar = new THREE.Mesh(
          arena.trackGeometry(new THREE.CylinderGeometry(0.135, 0.135, colW + 0.55, 12)),
          barMat,
        );
        bar.rotation.z = Math.PI / 2;
        bar.position.x = pullDir * 0.18;
        bar.castShadow = true;
        pinGroup.add(bar);
        const handle = new THREE.Group();
        const ring = torus(arena, 0.4, 0.13, '#FF2E54', 0, 0, 0);
        handle.add(ring);
        handle.add(sphere(arena, 0.15, '#FFD21F', 0, 0, 0.05, 0.3));
        handle.position.set(pullDir * (colW / 2 + 0.42), 0, 0.1);
        pinGroup.add(handle);
        // Bouncing arrow over the handle, shown on the selected pin.
        const arrow = new THREE.Group();
        const arrowCone = cone(arena, 0.24, 0.5, '#FFD21F', 0, 0, 0, 10);
        arrowCone.rotation.x = Math.PI;
        arrowCone.material = mat(arena, '#FFD21F', 0.3, { emissive: '#FFB800', emissiveIntensity: 0.8 });
        arrow.add(arrowCone);
        arrow.position.set(pullDir * (colW / 2 + 0.42), 0.78, 0.25);
        arrow.visible = false;
        pinGroup.add(arrow);

        pinGroup.position.set(colX, y - 0.72, 0.18);
        st.dynamic.add(pinGroup);
        st.pins.push({
          cell, group: pinGroup, barMat, handle, arrow, pullDir,
          pulled: false, pullAnim: 0,
        });
      });
    });
    // Selection order: bottom row first, left to right.
    st.pins.sort((a, b) => a.cell.row - b.cell.row || a.cell.colX - b.cell.colX);

    refreshTapTargets();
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
    // Platform the hero stands on.
    arena.scene.add(box(arena, w + 0.5, 0.5, 1.7, color, st.x, 0.3, 0, 0.45));
    arena.scene.add(box(arena, w + 0.2, 0.14, 1.45, '#FFFFFF', st.x, BASE_Y - 0.02, 0, 0.5));
    // Transparent cross-section: faint back panel + glass front, contents fully visible.
    const back = new THREE.Mesh(
      arena.trackGeometry(new THREE.BoxGeometry(w, TOP_Y - BASE_Y, 0.08)),
      arena.trackMaterial(new THREE.MeshBasicMaterial({
        color: '#EAF6FF', transparent: true, opacity: 0.35, depthWrite: false,
      })),
    );
    back.position.set(st.x, (TOP_Y + BASE_Y) / 2, -0.55);
    arena.scene.add(back);
    const glass = new THREE.Mesh(
      arena.trackGeometry(new THREE.BoxGeometry(w, TOP_Y - BASE_Y, 0.04)),
      arena.trackMaterial(new THREE.MeshBasicMaterial({
        color: '#FFFFFF', transparent: true, opacity: 0.07, depthWrite: false,
      })),
    );
    glass.position.set(st.x, (TOP_Y + BASE_Y) / 2, 0.62);
    arena.scene.add(glass);
    // Frame posts + centre divider + shelf lines (thin, never hiding contents).
    for (const px of [st.x - w / 2, st.x + w / 2]) {
      arena.scene.add(box(arena, 0.13, TOP_Y - BASE_Y, 0.13, color, px, (TOP_Y + BASE_Y) / 2, 0.55, 0.4));
    }
    for (const px of [st.x - w / 2, st.x, st.x + w / 2]) {
      arena.scene.add(box(arena, 0.13, TOP_Y - BASE_Y, 0.13, color, px, (TOP_Y + BASE_Y) / 2, -0.5, 0.4));
    }
    arena.scene.add(box(arena, w + 0.25, 0.16, 1.25, color, st.x, TOP_Y + 0.05, 0, 0.4));
    for (const y of [BASE_Y + 1.45, ROW_Y[0] + 0.62, ROW_Y[1] + 0.62]) {
      const shelf = box(arena, w, 0.05, 0.06, '#FFFFFF', st.x, y, 0.55, 0.5);
      shelf.castShadow = false;
      arena.scene.add(shelf);
    }
  }

  function pullPin(ctx: AdContext, st: Station, pin: Pin): void {
    pin.pulled = true;
    pin.pullAnim = 0.4;
    pin.arrow.visible = false;
    pin.cell.state = 'falling';
    pin.cell.vy = 0;
    st.lockTimer = Math.max(st.lockTimer, 0.55);
    audioManager.play('switch');
    // Move selection to the next unpulled pin.
    const next = st.pins.findIndex((p) => !p.pulled);
    if (next >= 0) st.selected = next;
  }

  function resolveCell(ctx: AdContext, st: Station, cell: Cell): void {
    cell.state = 'done';
    cell.group.visible = false;
    const pos = new THREE.Vector3(st.x, HERO_Y + 0.7, 0.4);
    const meta = KIND_META[cell.kind];
    if (isTreasure(cell.kind)) {
      ctx.addScore(st.actor, meta.points);
      ctx.arena.spawnBurst(pos, cell.kind === 'gem' ? '#FF2E8F' : '#FFC21F', 20);
      ctx.arena.emitEffect('mg-score', pos, st.actor.participant.colorHex);
      audioManager.play(cell.kind === 'gem' ? 'star' : 'score');
      const left = st.cells.filter((c) => isTreasure(c.kind) && c.state !== 'done').length;
      if (left === 0) {
        ctx.addScore(st.actor, 2);
        st.celebrate = 0.9;
        st.pendingNext = true;
        st.transitionTimer = 1.0;
        ctx.setStatus(`🎉 ${st.actor.participant.name} 拉完第${st.round}輪！獎勵 +2`, 1.6);
        audioManager.play('item');
      } else if (st.actor.participant.controlType === 'human') {
        ctx.setStatus(`${meta.label}掉下來了 +${meta.points}！還剩 ${left} 個寶藏`, 1.3);
      }
    } else {
      ctx.addScore(st.actor, meta.points);
      ctx.stun(st.actor, 1.25);
      ctx.arena.spawnBurst(pos, cell.kind === 'lava' ? '#FF5A1F' : '#3A4356', 24);
      ctx.arena.emitEffect('sparkle', pos, '#FF8A3D');
      audioManager.play('hit');
      ctx.setStatus(
        cell.kind === 'lava'
          ? `🌋 ${st.actor.participant.name} 拔到岩漿針！-3 暈眩`
          : `💣 ${st.actor.participant.name} 拔到炸彈針！-3 暈眩`,
        1.7,
      );
      st.pendingNext = true;
      st.transitionTimer = 1.25;
    }
  }

  return createAdGame(options, {
    duration: 45,
    skyTop: '#7C3AED',
    skyBottom: '#FFE9F3',
    fogColor: '#D8B4FE',
    floorColor: '#F5E6FF',
    floorStripe: '#E9D5FF',
    camera: { y: 5.4, z: 11.6, lookY: 3.15 },
    stationaryActors: true,
    hideCornerPads: true,
    startTag: '📌 直接點針頭拔！寶藏掉給你、岩漿炸彈別拔',
    objective: (ctx) => {
      if (ctx.timeLeft <= 6) return '⏰ 最後機會！拔寶藏針';
      if (ctx.humans.length === 1) {
        const st = stations.get(ctx.humans[0].playerId);
        return `📌 第${st?.round ?? 1}輪 · 點寶藏針，別點岩漿／炸彈`;
      }
      return '📌 每人一塔 · 先拉完先進下一輪';
    },
    spawnFor: (p) => [stationX.get(p.playerId) ?? 0, 0],
    setup: (ctx) => {
      ctxRef = ctx;
      // Direct tap on a pin handle pulls it (the ad-original interaction).
      const raycaster = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      ctx.arena.renderer.domElement.addEventListener('pointerdown', (e: PointerEvent) => {
        if (!ctx.running || !ctxRef) return;
        const rect = ctx.arena.renderer.domElement.getBoundingClientRect();
        ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(ndc, ctx.arena.camera);
        const hits = raycaster.intersectObjects(tapTargets, true);
        for (const hit of hits) {
          let node: THREE.Object3D | null = hit.object;
          while (node && !node.userData.pinTap) node = node.parent;
          if (!node) continue;
          const { pid, idx } = node.userData.pinTap as { pid: string; idx: number };
          const st = stations.get(pid);
          if (!st || st.actor.participant.controlType !== 'human') return;
          if (ctx.localPlayerId && pid !== ctx.localPlayerId) return;
          if (tryPullByIndex(ctx, pid, idx)) {
            ctx.sendDirectTap(st.actor.participant.slotIndex * 10 + idx);
          }
          return;
        }
      });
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
          selected: 0,
          selectCd: 0,
          lockTimer: 0,
          transitionTimer: 0,
          pendingNext: false,
          aiTimer: 0.8 + ctx.rng() * 0.8,
          celebrate: 0,
        };
        stations.set(actor.participant.playerId, st);
        buildStationFrame(ctx, st);
        buildPuzzle(ctx, st);
        actor.group.position.set(st.x, BASE_Y + 0.05, 0.1);
        actor.headingYaw = 0;
      }
    },
    applyRemoteTap: (index, playerId) => {
      if (!ctxRef || !playerId) return;
      tryPullByIndex(ctxRef, playerId, index % 10);
    },
    steerAi: (ctx, actor, dt) => {
      const st = stations.get(actor.participant.playerId)!;
      if (st.lockTimer > 0 || st.pendingNext || actor.stunTimer > 0) return { mx: 0, mz: 0 };
      st.aiTimer -= dt;
      if (st.aiTimer > 0) return { mx: 0, mz: 0 };
      const diff = actor.participant.aiDifficulty;
      st.aiTimer = diff === 'hard' ? 0.75 + ctx.rng() * 0.5
        : diff === 'normal' ? 1.15 + ctx.rng() * 0.6
          : 1.7 + ctx.rng() * 0.9;
      const open = st.pins.filter((p) => !p.pulled);
      if (open.length === 0) return { mx: 0, mz: 0 };
      const accuracy = diff === 'hard' ? 0.93 : diff === 'normal' ? 0.82 : 0.64;
      const treasures = open.filter((p) => isTreasure(p.cell.kind));
      const hazards = open.filter((p) => !isTreasure(p.cell.kind));
      const pool = ctx.rng() < accuracy || hazards.length === 0
        ? (treasures.length > 0 ? treasures : open)
        : hazards;
      const target = pool[Math.floor(ctx.rng() * pool.length)];
      st.selected = st.pins.indexOf(target);
      return { mx: 0, mz: 0, act: true };
    },
    update: (ctx, dt, elapsed) => {
      for (const actor of ctx.actors) {
        const pid = actor.participant.playerId;
        const st = stations.get(pid)!;
        const isHuman = actor.participant.controlType === 'human';

        // Hero waits in the bottom chamber, fully visible.
        const bounce = st.celebrate > 0 ? Math.abs(Math.sin(elapsed * 10)) * 0.35 : 0;
        if (st.celebrate > 0) st.celebrate -= dt;
        actor.group.position.set(st.x, BASE_Y + 0.05 + bounce, 0.1);
        actor.headingYaw = 0;
        ctx.setReady(actor, st.lockTimer > 0 || st.pendingNext ? 0.3 : 1);

        if (st.lockTimer > 0) st.lockTimer -= dt;
        if (st.selectCd > 0) st.selectCd -= dt;

        // Human pin selection with the stick.
        if (isHuman && !st.pendingNext && st.selectCd <= 0) {
          const stick = ctx.sticks.get(pid) ?? { mx: 0, mz: 0 };
          const openIdx = st.pins.map((p, i) => (p.pulled ? -1 : i)).filter((i) => i >= 0);
          if (openIdx.length > 0 && (Math.abs(stick.mx) > 0.55 || Math.abs(stick.mz) > 0.55)) {
            const dir = Math.abs(stick.mx) >= Math.abs(stick.mz)
              ? Math.sign(stick.mx)
              : (stick.mz < 0 ? 1 : -1);
            const cur = openIdx.indexOf(st.selected);
            const nextPos = ((cur < 0 ? 0 : cur) + dir + openIdx.length) % openIdx.length;
            st.selected = openIdx[nextPos];
            st.selectCd = 0.24;
            audioManager.play('tap');
          }
        }

        // Selected pin highlight: gold bar, pulsing handle, bouncing arrow.
        st.pins.forEach((pin, i) => {
          const sel = i === st.selected && !pin.pulled && !st.pendingNext;
          pin.arrow.visible = sel;
          if (sel) {
            pin.arrow.position.y = 0.78 + Math.abs(Math.sin(elapsed * 6)) * 0.22;
            pin.barMat.emissiveIntensity = 0.75 + Math.sin(elapsed * 8) * 0.35;
            const s = 1.18 + Math.sin(elapsed * 8) * 0.1;
            pin.handle.scale.setScalar(s);
          } else {
            pin.barMat.emissiveIntensity = 0;
            pin.handle.scale.setScalar(1);
          }
          if (pin.pullAnim > 0) {
            pin.pullAnim -= dt;
            pin.group.position.x += pin.pullDir * dt * 3.4;
            if (pin.pullAnim <= 0) pin.group.visible = false;
          }
        });

        // Falling contents drop straight to the hero.
        for (const cell of st.cells) {
          if (cell.state !== 'falling') continue;
          cell.vy -= 11 * dt;
          cell.group.position.y += cell.vy * dt;
          cell.group.position.x += (st.x - cell.group.position.x) * Math.min(1, dt * 3.2);
          cell.group.rotation.z += dt * (isTreasure(cell.kind) ? 1.2 : 2.4);
          if (cell.group.position.y <= HERO_Y + 0.55) resolveCell(ctx, st, cell);
        }

        // Round transition: first to finish advances immediately.
        if (st.pendingNext) {
          st.transitionTimer -= dt;
          if (st.transitionTimer <= 0 && ctx.timeLeft > 1) {
            st.round += 1;
            buildPuzzle(ctx, st);
            ctx.arena.spawnBurst(new THREE.Vector3(st.x, 3.6, 0.5), '#FFD21F', 16);
            if (isHuman) audioManager.play('item');
          }
          continue;
        }

        // Pull the selected pin.
        if (ctx.pressed.has(pid) && st.lockTimer <= 0 && actor.stunTimer <= 0) {
          const pin = st.pins[st.selected];
          if (pin && !pin.pulled) {
            ctx.feedback.success(actor);
            pullPin(ctx, st, pin);
          } else if (isHuman && ctx.feedback.denied(actor)) {
            audioManager.play('back');
          }
        }
      }
    },
  });
};
