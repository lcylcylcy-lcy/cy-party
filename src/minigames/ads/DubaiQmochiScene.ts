import * as THREE from 'three';
import type { MinigameSceneFactory } from '../core/types';
import type { MinigameActor } from '../scenes/MinigameArenaBase';
import { box, cyl, sphere, torus } from '../scenes/DecorKit';
import {
  audioManager, createAdGame, createProgressStrip, ownViewLayout,
  type AdContext,
} from './shared';

/**
 * 杜拜巧克力Q餅製作 — 像廣告製作遊戲那種一步一步的手感流程，
 * 只看自己的製作台大畫面（其他人只在右側小列顯示進度），
 * 全觸控、沒有搖桿，限時內重複做一顆又一顆：
 *   1. 拌開心果餡：手指轉圈攪拌（轉滿 1.5 圈）
 *   2. 揉麵團：手指左右來回搓揉（換方向 6 次，麵團跟著壓扁拉長）
 *   3. 包餡封口：指針來回跑，點一下畫面停在綠區封口（越準分越高）
 *   4. 裹巧克力：手指往下拖把Q餅浸進巧克力鍋，厚度到甜區往上拉起
 *   5. 撒開心果碎：連點畫面撒料（8 下），完成一顆上桌展示
 * 每步都得分，封口+裹醬都完美有額外獎勵；做完立刻下一顆。
 * AI 用計時推進同樣的步驟動畫，難度決定速度與完美率。
 */

const DURATION = 60;
const TABLE_Y = 1.55;
const PRODUCT_Y = 2.18;

type StepId = 'mix' | 'knead' | 'seal' | 'coat' | 'sprinkle' | 'done';

const STEP_ORDER: StepId[] = ['mix', 'knead', 'seal', 'coat', 'sprinkle'];
const STEP_ICON: Record<StepId, string> = {
  mix: '🥄', knead: '🫓', seal: '🎯', coat: '🍫', sprinkle: '💚', done: '✨',
};
const STEP_GESTURE: Record<StepId, string> = {
  mix: '手指轉圈拌餡',
  knead: '手指左右搓揉麵團',
  seal: '點一下，停在綠區封口',
  coat: '往下拖浸醬，再往上拉起',
  sprinkle: '連點撒開心果碎',
  done: '完成！下一顆馬上來',
};
const STEP_SHORT: Record<StepId, string> = {
  mix: '拌餡', knead: '揉麵', seal: '封口', coat: '裹醬', sprinkle: '撒料', done: '完成',
};

interface Lane {
  actor: MinigameActor;
  x: number;
  step: StepId;
  progress: number;
  cakes: number;
  perfectSteps: number;
  product: THREE.Group;
  viewIndex: number;
  // touch gesture state (finger NDC; null = finger up)
  touchPrev: { x: number; y: number } | null;
  touchArmed: boolean;
  lastAngle: number | null;
  mixAngle: number;
  kneadAnchorX: number | null;
  kneadDx: number;
  lastDirX: number;
  coatStartY: number | null;
  dipDepth: number;
  needle: number;
  needleDir: number;
  coatGauge: number;
  dipping: boolean;
  sprinkleCount: number;
  doneTimer: number;
  aiTimer: number;
  aiDuration: number;
  animPhase: number;
}

export const createDubaiQmochiScene: MinigameSceneFactory = (options) => {
  // 只看自己：自己的製作台大畫面，其他人進右側進度小列。
  const { visibleIds, visibleSet, laneX, width: laneWidth } =
    ownViewLayout(options, [5.8, 4.6, 3.9, 3.4]);
  const lanes = new Map<string, Lane>();
  const strip = createProgressStrip(options.container, options.participants, visibleSet, (p) => {
    const lane = lanes.get(p.playerId);
    return lane ? `🍫 ${lane.cakes}顆 · ${STEP_SHORT[lane.step]}` : '🍫 0顆';
  });


  // ----- Step card: one integrated glass card at the bottom of each
  // visible split (current step big + gesture + 5-segment progress +
  // sweet-zone gauge for seal/coat). Replaces the old stack of floating
  // label sprite / dots / progress bar / gauge above the station, which
  // collided with the top HUD banner. pointer-events:none so every
  // touch gesture passes straight through to the game.
  interface StepCard {
    root: HTMLDivElement;
    icon: HTMLSpanElement;
    gesture: HTMLSpanElement;
    meta: HTMLSpanElement;
    segments: { fill: HTMLDivElement; label: HTMLSpanElement }[];
    gauge: HTMLDivElement;
    needle: HTMLDivElement;
    lastKey: string;
  }
  const stepCards = new Map<string, StepCard>();
  function ensureStepCard(lane: Lane): StepCard | null {
    if (lane.viewIndex < 0) return null;
    const pid = lane.actor.participant.playerId;
    const existing = stepCards.get(pid);
    if (existing) return existing;
    const container = options.container;
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
    const count = Math.max(1, visibleIds.length);
    const scale = count <= 2 ? 1 : count === 3 ? 0.8 : 0.64;
    const root = document.createElement('div');
    root.style.cssText = [
      'position:absolute', 'z-index:6', 'pointer-events:none',
      `left:${((lane.viewIndex + 0.5) / count) * 100}%`,
      'bottom:max(10px,env(safe-area-inset-bottom))',
      `transform:translateX(-50%) scale(${scale})`, 'transform-origin:bottom center',
      `width:min(520px,${94 / count}vw)`, 'box-sizing:border-box',
      'background:rgba(255,251,243,.88)', 'backdrop-filter:blur(12px) saturate(1.4)',
      '-webkit-backdrop-filter:blur(12px) saturate(1.4)',
      'border:1px solid rgba(255,255,255,.9)', 'border-radius:20px',
      'box-shadow:0 10px 28px rgba(92,51,23,.22)', 'padding:9px 14px 11px',
      'font-family:system-ui,"PingFang TC","Microsoft JhengHei",sans-serif',
      'color:#3B2314',
    ].join(';');
    const color = lane.actor.participant.colorHex;
    root.innerHTML =
      `<div style="display:flex;align-items:center;gap:10px">` +
      `<span data-icon style="flex:none;width:38px;height:38px;border-radius:13px;` +
      `background:${color};display:flex;align-items:center;justify-content:center;` +
      `font-size:21px;box-shadow:inset 0 -3px 0 rgba(0,0,0,.14)"></span>` +
      `<span data-gesture style="flex:1;min-width:0;font-size:19px;font-weight:900;` +
      `letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>` +
      `<span data-meta style="flex:none;font-size:13px;font-weight:800;color:#8A5A33;` +
      `background:rgba(176,123,84,.14);border-radius:999px;padding:4px 10px"></span></div>` +
      `<div data-gauge style="display:none;position:relative;height:12px;margin-top:8px;` +
      `border-radius:999px;background:#EADBC8;overflow:hidden">` +
      `<div style="position:absolute;top:0;bottom:0;left:55%;width:40%;background:#BBF7D0"></div>` +
      `<div style="position:absolute;top:0;bottom:0;left:66%;width:18%;background:#22C55E"></div>` +
      `<div data-needle style="position:absolute;top:-1px;bottom:-1px;width:5px;margin-left:-2.5px;` +
      `border-radius:3px;background:#FF2E54;box-shadow:0 0 0 2px #fff"></div></div>` +
      `<div style="display:flex;gap:5px;margin-top:8px">` +
      STEP_ORDER.map((id) =>
        `<div style="flex:1;position:relative;height:20px;border-radius:7px;` +
        `background:rgba(176,123,84,.16);overflow:hidden">` +
        `<div data-fill style="position:absolute;inset:0;width:0%;background:#22C55E"></div>` +
        `<span data-seglabel style="position:absolute;inset:0;display:flex;align-items:center;` +
        `justify-content:center;font-size:11.5px;font-weight:800;color:#8A5A33">` +
        `${STEP_ICON[id]} ${STEP_SHORT[id]}</span></div>`,
      ).join('') + `</div>`;
    container.appendChild(root);
    const card: StepCard = {
      root,
      icon: root.querySelector('[data-icon]') as HTMLSpanElement,
      gesture: root.querySelector('[data-gesture]') as HTMLSpanElement,
      meta: root.querySelector('[data-meta]') as HTMLSpanElement,
      segments: [...root.querySelectorAll('[data-fill]')].map((fill, i) => ({
        fill: fill as HTMLDivElement,
        label: root.querySelectorAll('[data-seglabel]')[i] as HTMLSpanElement,
      })),
      gauge: root.querySelector('[data-gauge]') as HTMLDivElement,
      needle: root.querySelector('[data-needle]') as HTMLDivElement,
      lastKey: '',
    };
    stepCards.set(pid, card);
    return card;
  }
  function refreshStepCard(lane: Lane): void {
    const card = ensureStepCard(lane);
    if (!card) return;
    const stepIdx = lane.step === 'done' ? 5 : STEP_ORDER.indexOf(lane.step);
    const frac = Math.max(0, Math.min(1, lane.progress));
    const gaugeValue = lane.step === 'seal' ? lane.needle
      : lane.step === 'coat' ? Math.min(1, lane.coatGauge) : -1;
    // Quantize so DOM writes happen only on visible change.
    const key = [lane.step, lane.cakes, Math.round(frac * 40),
      Math.round(gaugeValue * 60)].join('|');
    if (key === card.lastKey) return;
    card.lastKey = key;
    card.icon.textContent = STEP_ICON[lane.step];
    card.gesture.textContent = STEP_GESTURE[lane.step];
    card.meta.textContent = lane.step === 'done'
      ? `🍫 ${lane.cakes} 顆`
      : `第 ${stepIdx + 1}/5 步 · 🍫 ${lane.cakes}`;
    card.segments.forEach((seg, i) => {
      const fillPct = i < stepIdx ? 100 : i === stepIdx ? frac * 100 : 0;
      seg.fill.style.width = `${fillPct}%`;
      seg.fill.style.background = i < stepIdx ? '#22C55E' : lane.actor.participant.colorHex;
      seg.label.style.color = i <= stepIdx && fillPct > 45 ? '#FFFFFF'
        : i === stepIdx ? '#3B2314' : '#8A5A33';
      seg.label.textContent = `${i < stepIdx ? '✓' : STEP_ICON[STEP_ORDER[i]]} ${STEP_SHORT[STEP_ORDER[i]]}`;
    });
    if (gaugeValue >= 0) {
      card.gauge.style.display = 'block';
      card.needle.style.left = `${gaugeValue * 100}%`;
    } else {
      card.gauge.style.display = 'none';
    }
  }

  function buildProduct(ctx: AdContext, lane: Lane): void {
    const { arena } = ctx;
    for (const child of [...lane.product.children]) lane.product.remove(child);
    const g = lane.product;
    const step = lane.step;
    if (step === 'mix') {
      // Bowl of pistachio-knafeh filling + spoon.
      const bowl = cyl(arena, 0.95, 0.62, 0.62, '#FFFFFF', 0, -0.35, 0, 24, 0.35);
      const filling = sphere(arena, 0.82, '#7FB069', 0, -0.08, 0, 0.7);
      filling.scale.set(1, 0.42, 1);
      g.add(bowl, filling);
      for (let i = 0; i < 14; i++) {
        const a = ctx.rng() * Math.PI * 2;
        const r = ctx.rng() * 0.62;
        const shred = box(arena, 0.2, 0.05, 0.06, i % 2 ? '#A7C957' : '#588157',
          Math.cos(a) * r, 0.12, Math.sin(a) * r, 0.7);
        shred.rotation.y = ctx.rng() * Math.PI;
        g.add(shred);
      }
      const spoon = new THREE.Group();
      spoon.add(box(arena, 0.09, 1.15, 0.09, '#C0C7D1', 0, 0.45, 0, 0.3));
      const spoonHead = sphere(arena, 0.17, '#E2E8F0', 0, -0.12, 0, 0.3);
      spoonHead.scale.set(1, 1.3, 0.5);
      spoon.add(spoonHead);
      spoon.name = 'spoon';
      spoon.position.set(0.45, 0.1, 0.25);
      spoon.rotation.z = -0.5;
      g.add(spoon);
    } else if (step === 'knead') {
      const dough = sphere(arena, 0.78, '#FFF1DE', 0, -0.25, 0, 0.65);
      dough.name = 'dough';
      dough.scale.set(1.15, 0.72, 1);
      const dust = cyl(arena, 1.05, 1.15, 0.07, '#FFFFFF', 0, -0.78, 0, 24, 0.9);
      g.add(dust, dough);
    } else if (step === 'seal') {
      // Flattened dough disc with green filling mound, edges folding up.
      const disc = cyl(arena, 1.0, 1.05, 0.16, '#FFF1DE', 0, -0.62, 0, 28, 0.65);
      const filling = sphere(arena, 0.55, '#7FB069', 0, -0.32, 0, 0.7);
      filling.scale.set(1, 0.78, 1);
      g.add(disc, filling);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const flap = sphere(arena, 0.34, '#FFE9D2', Math.cos(a) * 0.82, -0.42, Math.sin(a) * 0.82, 0.65);
        flap.scale.set(0.8, 0.55, 0.8);
        flap.name = `flap${i}`;
        g.add(flap);
      }
    } else if (step === 'coat' || step === 'sprinkle' || step === 'done') {
      // Sealed Q餅： plump round mochi; chocolate shell grows while coating.
      const mochi = sphere(arena, 0.82, '#FFF6EA', 0, -0.3, 0, 0.55);
      mochi.scale.set(1.12, 0.78, 1.12);
      g.add(mochi);
      const shell = sphere(arena, 0.85, '#5C3317', 0, -0.28, 0, 0.32);
      shell.name = 'shell';
      shell.scale.set(1.13, 0.8, 1.13);
      shell.visible = step !== 'coat';
      g.add(shell);
      const pinch = sphere(arena, 0.2, step === 'coat' ? '#FFF6EA' : '#5C3317', 0, 0.38, 0, 0.5);
      pinch.scale.set(1, 0.7, 1);
      g.add(pinch);
      if (step === 'sprinkle' || step === 'done') {
        const nutCount = step === 'done' ? 26 : 0;
        for (let i = 0; i < nutCount; i++) addNut(ctx, lane);
        // Pistachio drizzle lines.
        for (let i = -1; i <= 1; i++) {
          const line = torus(arena, 0.62 - Math.abs(i) * 0.16, 0.035, '#A7C957', 0, 0.28 - Math.abs(i) * 0.1, 0);
          line.rotation.x = Math.PI / 2;
          line.scale.set(1.1, 1.1, 1);
          g.add(line);
        }
      }
      if (step === 'done') {
        const plate = cyl(arena, 1.15, 0.9, 0.12, '#FFFFFF', 0, -0.92, 0, 28, 0.3);
        g.add(plate);
      }
    }
    g.position.set(lane.x, PRODUCT_Y, 0.35);
    g.rotation.set(0, 0, 0);
  }

  function addNut(ctx: AdContext, lane: Lane): void {
    const a = ctx.rng() * Math.PI * 2;
    const r = Math.sqrt(ctx.rng()) * 0.72;
    const nut = box(ctx.arena, 0.13, 0.06, 0.08, ctx.rng() > 0.5 ? '#A7C957' : '#588157',
      Math.cos(a) * r * 1.1, 0.34 - r * r * 0.32, Math.sin(a) * r * 1.1, 0.7);
    nut.rotation.y = ctx.rng() * Math.PI;
    lane.product.add(nut);
  }

  function setStep(ctx: AdContext, lane: Lane, step: StepId): void {
    lane.step = step;
    lane.progress = 0;
    // A finger still down from the previous step must lift first, so the
    // seal tap doesn't instantly finish coating / sprinkle etc.
    lane.touchArmed = lane.touchPrev === null;
    lane.lastAngle = null;
    lane.kneadAnchorX = null;
    lane.kneadDx = 0;
    lane.lastDirX = 0;
    lane.coatStartY = null;
    lane.dipDepth = 0;
    lane.needle = 0;
    lane.needleDir = 1;
    lane.coatGauge = 0;
    lane.dipping = false;
    lane.sprinkleCount = 0;
    lane.aiTimer = 0;
    const diff = lane.actor.participant.aiDifficulty;
    const base = step === 'mix' ? 2.6 : step === 'knead' ? 2.4 : step === 'seal' ? 1.5
      : step === 'coat' ? 2.0 : step === 'sprinkle' ? 1.8 : 1.1;
    lane.aiDuration = base * (diff === 'hard' ? 0.72 : diff === 'normal' ? 1 : 1.35)
      * (0.85 + ctx.rng() * 0.4);
    buildProduct(ctx, lane);
    refreshStepCard(lane);
  }

  function completeStep(ctx: AdContext, lane: Lane, quality: number): void {
    // quality: 1 ok / 2 good / 3 perfect (gesture steps pass 2).
    const actor = lane.actor;
    const isHuman = actor.participant.controlType === 'human';
    if (lane.step === 'seal' || lane.step === 'coat') {
      ctx.addScore(actor, quality);
      if (quality === 3) lane.perfectSteps += 1;
      if (isHuman) {
        ctx.setStatus(quality === 3
          ? `🎯 ${actor.participant.name} ${lane.step === 'seal' ? '封口' : '裹醬'}完美 +3`
          : quality === 2 ? `✨ ${actor.participant.name} 做得不錯 +2`
          : `👍 ${actor.participant.name} 完成一步 +1`, 1.3);
      }
    } else if (lane.step !== 'sprinkle') {
      ctx.addScore(actor, 2);
    }
    audioManager.play(quality === 3 ? 'star' : 'score');
    ctx.arena.spawnBurst(
      new THREE.Vector3(lane.x, PRODUCT_Y + 0.5, 0.8),
      quality === 3 ? '#FFD21F' : '#A7C957', quality === 3 ? 16 : 8,
    );
    const idx = STEP_ORDER.indexOf(lane.step);
    if (lane.step === 'sprinkle') {
      lane.cakes += 1;
      ctx.addScore(actor, 5); // sprinkle +2 and cake complete +3
      const perfectCake = lane.perfectSteps >= 2;
      if (perfectCake) ctx.addScore(actor, 2);
      if (isHuman) {
        ctx.setStatus(
          `🍫 ${actor.participant.name} 完成第 ${lane.cakes} 顆杜拜巧克力Q餅！${perfectCake ? '完美工藝 +2' : ''}`,
          1.8,
        );
      }
      audioManager.play('star');
      ctx.arena.spawnBurst(new THREE.Vector3(lane.x, PRODUCT_Y + 0.7, 0.9), '#FF4D8D', 26);
      lane.perfectSteps = 0;
      lane.doneTimer = 1.15;
      setStep(ctx, lane, 'done');
    } else {
      setStep(ctx, lane, STEP_ORDER[idx + 1]);
    }
  }

  function aiQuality(ctx: AdContext, lane: Lane): number {
    const diff = lane.actor.participant.aiDifficulty;
    const roll = ctx.rng();
    if (diff === 'hard') return roll < 0.55 ? 3 : roll < 0.9 ? 2 : 1;
    if (diff === 'normal') return roll < 0.3 ? 3 : roll < 0.75 ? 2 : 1;
    return roll < 0.12 ? 3 : roll < 0.5 ? 2 : 1;
  }

  return createAdGame(options, {
    duration: DURATION,
    camera: { y: 3.15, z: 7.2, lookY: 3.15 },
    stationaryActors: true,
    hideCornerPads: true,
    skyTop: '#7FB069',
    skyBottom: '#FFF3E0',
    fogColor: '#DDE8CB',
    floorColor: '#F7E8D0',
    floorStripe: '#EFD9B4',
    startTag: '🍫 杜拜巧克力Q餅開工！',
    objective: () => '',
    spawnFor: (p) => [(laneX.get(p.playerId) ?? 0) - laneWidth / 2 + 0.45, 1.7],
    onDispose: () => { strip.dispose(); stepCards.forEach((c) => c.root.remove()); stepCards.clear(); },
    // Own station fills the screen (split per visible human), centered.
    splitCameras: (ctx) => {
      const count = visibleIds.length;
      const canvas = ctx.arena.renderer.domElement;
      const laneAspect = (Math.max(1, canvas.clientWidth) / count)
        / Math.max(1, canvas.clientHeight);
      const fov = 50;
      const tanHalf = Math.tan(THREE.MathUtils.degToRad(fov / 2));
      const dist = Math.max(3.35 / tanHalf, (laneWidth / 2 + 0.35) / (tanHalf * laneAspect));
      return visibleIds.map((id, i) => ({
        left: i / count,
        width: 1 / count,
        position: new THREE.Vector3(laneX.get(id) ?? 0, 3.15, dist),
        lookAt: new THREE.Vector3(laneX.get(id) ?? 0, 3.15, 0),
        fov,
      }));
    },
    setup: (ctx) => {
      const { arena } = ctx;
      for (const actor of ctx.actors) {
        const x = laneX.get(actor.participant.playerId) ?? 0;
        const w = laneWidth;
        const color = actor.participant.colorHex;
        // Kitchen counter + back panel + shelf props.
        const back = box(arena, w, 5.6, 0.18, '#FFF8EC', x, 3.1, -0.85, 0.85);
        back.castShadow = false;
        arena.scene.add(back);
        arena.scene.add(box(arena, w + 0.35, 0.24, 0.3, color, x, 5.95, -0.8, 0.5));
        arena.scene.add(box(arena, w + 0.4, 0.35, 2.1, '#B07B54', x, TABLE_Y - 0.55, 0.35, 0.6));
        arena.scene.add(box(arena, w + 0.4, 1.15, 1.9, color, x, 0.55, 0.35, 0.55));
        // Ingredient jars on the shelf.
        const jarColors = ['#7FB069', '#5C3317', '#FFF1DE'];
        jarColors.forEach((jc, i) => {
          const jx = x - w / 2 + 0.55 + i * 0.62;
          arena.scene.add(cyl(arena, 0.2, 0.22, 0.52, jc, jx, TABLE_Y - 0.05, -0.35, 14, 0.4));
          arena.scene.add(cyl(arena, 0.22, 0.22, 0.09, '#8A5A33', jx, TABLE_Y + 0.25, -0.35, 14, 0.5));
        });
        // Chocolate pot (front right of the station).
        const pot = cyl(arena, 0.62, 0.5, 0.55, '#3A4356', x + w / 2 - 0.72, TABLE_Y - 0.1, 0.95, 20, 0.4);
        const chocTop = cyl(arena, 0.55, 0.55, 0.08, '#5C3317', x + w / 2 - 0.72, TABLE_Y + 0.18, 0.95, 20, 0.25);
        arena.scene.add(pot, chocTop);

        const product = new THREE.Group();
        arena.scene.add(product);

        const lane: Lane = {
          actor, x, step: 'mix', progress: 0, cakes: 0, perfectSteps: 0,
          product,
          viewIndex: visibleIds.indexOf(actor.participant.playerId),
          touchPrev: null, touchArmed: true,
          lastAngle: null, mixAngle: 0, kneadAnchorX: null, kneadDx: 0, lastDirX: 0,
          coatStartY: null, dipDepth: 0,
          needle: 0, needleDir: 1,
          coatGauge: 0, dipping: false, sprinkleCount: 0, doneTimer: 0,
          aiTimer: 0, aiDuration: 2, animPhase: ctx.rng() * Math.PI * 2,
        };
        lanes.set(actor.participant.playerId, lane);
        setStep(ctx, lane, 'mix');
        actor.group.visible = visibleSet.has(actor.participant.playerId);
        actor.headingYaw = 0.35;
      }
    },
    steerAi: () => ({ mx: 0, mz: 0 }),
    update: (ctx, dt, elapsed) => {
      strip.refresh();
      for (const lane of lanes.values()) {
        const actor = lane.actor;
        const pid = actor.participant.playerId;
        const isHuman = actor.participant.controlType === 'human';
        // Finger point in NDC from the touch layer; moveX=10 means finger up.
        const stick = ctx.sticks.get(pid) ?? { mx: 10, mz: 10 };
        const touching = isHuman && Math.abs(stick.mx) <= 1.01 && Math.abs(stick.mz) <= 1.01;
        const touch = touching ? { x: stick.mx, y: stick.mz } : null;
        if (!touching) lane.touchArmed = true;
        lane.animPhase += dt * 6;

        if (lane.step === 'done') {
          refreshStepCard(lane);
          lane.touchPrev = touch;
          lane.product.rotation.y += dt * 2.2;
          lane.product.position.y = PRODUCT_Y + Math.sin(elapsed * 5) * 0.08;
          lane.doneTimer -= dt;
          if (lane.doneTimer <= 0) setStep(ctx, lane, 'mix');
          continue;
        }

        if (!isHuman) {
          lane.touchPrev = null;
          // AI: timed progress with the same step animations.
          lane.aiTimer += dt;
          lane.progress = Math.min(1, lane.aiTimer / lane.aiDuration);
          if (lane.step === 'seal') {
            lane.needle = (Math.sin(elapsed * 3.4 + lane.animPhase) + 1) / 2;
          }
          if (lane.step === 'coat') lane.coatGauge = lane.progress;
          if (lane.step === 'sprinkle' && Math.floor(lane.progress * 8) > lane.sprinkleCount) {
            lane.sprinkleCount += 1;
            for (let i = 0; i < 3; i++) addNut(ctx, lane);
            audioManager.play('tap');
          }
          if (lane.aiTimer >= lane.aiDuration) {
            completeStep(ctx, lane, aiQuality(ctx, lane));
            continue;
          }
        } else if (lane.step === 'mix') {
          // Finger circles around the bowl: accumulate turning angle.
          if (touch && lane.touchArmed) {
            const count = Math.max(1, visibleIds.length);
            const cx = lane.viewIndex >= 0
              ? -1 + (lane.viewIndex + 0.5) * (2 / count) : 0;
            const aspect = Math.max(1, options.container.clientWidth)
              / Math.max(1, options.container.clientHeight);
            const dx = (touch.x - cx) * aspect;
            const dy = touch.y - 0.02;
            if (Math.hypot(dx, dy) > 0.3) {
              const angle = Math.atan2(dy, dx);
              lane.mixAngle = angle;
              if (lane.lastAngle !== null) {
                let delta = angle - lane.lastAngle;
                while (delta > Math.PI) delta -= Math.PI * 2;
                while (delta < -Math.PI) delta += Math.PI * 2;
                const before = lane.progress;
                lane.progress += Math.abs(delta) / (Math.PI * 3); // 1.5 turns
                if (Math.floor(before * 3) !== Math.floor(lane.progress * 3)) {
                  audioManager.play('tap');
                }
              }
              lane.lastAngle = angle;
            } else {
              lane.lastAngle = null;
            }
          } else {
            lane.lastAngle = null;
          }
          if (lane.progress >= 1) { lane.touchPrev = touch; completeStep(ctx, lane, 2); continue; }
        } else if (lane.step === 'knead') {
          // Finger rubs left-right: count direction reversals past a travel.
          if (touch && lane.touchArmed) {
            if (lane.kneadAnchorX === null) lane.kneadAnchorX = touch.x;
            lane.kneadDx = touch.x - lane.kneadAnchorX;
            if (Math.abs(lane.kneadDx) > 0.2) {
              const dirX = lane.kneadDx > 0 ? 1 : -1;
              if (lane.lastDirX !== 0 && dirX !== lane.lastDirX) {
                lane.progress += 1 / 6;
                audioManager.play('tap');
                if (lane.progress >= 1) { lane.touchPrev = touch; completeStep(ctx, lane, 2); continue; }
              }
              lane.lastDirX = dirX;
              lane.kneadAnchorX = touch.x;
              lane.kneadDx = 0;
            }
          } else {
            lane.kneadAnchorX = null;
            lane.kneadDx = 0;
          }
        } else if (lane.step === 'seal') {
          lane.needle += lane.needleDir * dt * 1.15;
          if (lane.needle > 1) { lane.needle = 1; lane.needleDir = -1; }
          if (lane.needle < 0) { lane.needle = 0; lane.needleDir = 1; }
          lane.progress = lane.needle;
          if (ctx.pressed.has(pid) && lane.touchArmed) {
            const dist = Math.abs(lane.needle - 0.75);
            lane.touchPrev = touch;
            completeStep(ctx, lane, dist <= 0.09 ? 3 : dist <= 0.2 ? 2 : 1);
            continue;
          }
        } else if (lane.step === 'coat') {
          // Drag down to dip into the chocolate, drag back up to lift out.
          if (touch && lane.touchArmed) {
            if (lane.coatStartY === null) lane.coatStartY = touch.y;
            lane.dipDepth = THREE.MathUtils.clamp(
              (lane.coatStartY - touch.y) / 0.5, 0, 1,
            );
            if (lane.dipDepth > 0.3) {
              lane.dipping = true;
              lane.coatGauge = Math.min(1.15, lane.coatGauge + dt * 0.5 * (0.6 + lane.dipDepth));
            } else if (lane.dipping && touch.y > lane.coatStartY - 0.06) {
              const dist = Math.abs(lane.coatGauge - 0.75);
              lane.touchPrev = touch;
              completeStep(ctx, lane, dist <= 0.1 ? 3 : dist <= 0.22 ? 2 : 1);
              continue;
            }
          } else if (!touch && lane.touchPrev && lane.dipping) {
            // Finger lifted while dipped: that lift-out finishes the coat.
            const dist = Math.abs(lane.coatGauge - 0.75);
            lane.touchPrev = null;
            completeStep(ctx, lane, dist <= 0.1 ? 3 : dist <= 0.22 ? 2 : 1);
            continue;
          } else if (!touch) {
            lane.coatStartY = null;
            lane.dipDepth = 0;
          }
          lane.progress = Math.min(1, lane.coatGauge);
        } else if (lane.step === 'sprinkle') {
          if (ctx.pressed.has(pid) && lane.touchArmed) {
            lane.sprinkleCount += 1;
            lane.progress = lane.sprinkleCount / 8;
            for (let i = 0; i < 3; i++) addNut(ctx, lane);
            audioManager.play('tap');
            ctx.arena.spawnBurst(
              new THREE.Vector3(lane.x, PRODUCT_Y + 0.8, 0.8), '#A7C957', 5,
            );
            if (lane.sprinkleCount >= 8) { lane.touchPrev = touch; completeStep(ctx, lane, 2); continue; }
          }
        }
        lane.touchPrev = touch;

        // ----- Step animations -----
        const g = lane.product;
        if (lane.step === 'mix') {
          const spoon = g.getObjectByName('spoon');
          if (spoon) {
            const a = isHuman && touch ? lane.mixAngle : elapsed * 5 + lane.animPhase;
            spoon.position.set(Math.cos(a) * 0.45, 0.12 + Math.sin(elapsed * 7) * 0.05, 0.25 + Math.sin(a) * 0.3);
            spoon.rotation.z = -0.5 + Math.cos(a) * 0.25;
          }
          g.rotation.y = Math.sin(elapsed * 2.4) * 0.06;
        } else if (lane.step === 'knead') {
          const dough = g.getObjectByName('dough');
          if (dough) {
            const squash = isHuman
              ? THREE.MathUtils.clamp(lane.kneadDx * 3.2, -1, 1)
              : Math.sin(elapsed * 5.2 + lane.animPhase);
            dough.scale.set(1.15 + Math.abs(squash) * 0.35, 0.72 - Math.abs(squash) * 0.16, 1);
            dough.position.x = squash * 0.22;
          }
        } else if (lane.step === 'seal') {
          const fold = isHuman ? lane.needle : lane.progress;
          for (let i = 0; i < 6; i++) {
            const flap = g.getObjectByName(`flap${i}`);
            if (flap) {
              const a = (i / 6) * Math.PI * 2;
              const r = 0.82 - fold * 0.42;
              flap.position.set(Math.cos(a) * r, -0.42 + fold * 0.4, Math.sin(a) * r);
            }
          }
        } else if (lane.step === 'coat') {
          const dip = isHuman ? lane.dipDepth : Math.min(1, lane.coatGauge * 1.6);
          g.position.y = PRODUCT_Y - dip * 0.55 + Math.sin(elapsed * 3) * 0.03;
          g.position.x = lane.x + dip * (laneWidth / 2 - 0.72) * 0.55;
          const shell = g.getObjectByName('shell');
          if (shell) {
            shell.visible = lane.coatGauge > 0.06;
            const s = 0.6 + Math.min(0.53, lane.coatGauge * 0.55);
            shell.scale.set(1.13 * s / 1.13 + 0.35, 0.8 * s, 1.13 * s / 1.13 + 0.35);
          }
        } else if (lane.step === 'sprinkle') {
          g.position.y = PRODUCT_Y + Math.abs(Math.sin(elapsed * 6 + lane.animPhase)) * 0.05;
        }
        if (lane.step !== 'coat') {
          g.position.x = lane.x;
          if (lane.step !== 'sprinkle') g.position.y = PRODUCT_Y;
        }

        refreshStepCard(lane);
        ctx.setReady(actor, lane.step === 'seal' || lane.step === 'sprinkle' ? 1 : 0.4);
      }
    },
  });
};
