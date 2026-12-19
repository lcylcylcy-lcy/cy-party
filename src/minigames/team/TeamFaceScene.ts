import * as THREE from 'three';
import type { MinigameParticipant, MinigameSceneFactory } from '../core/types';
import { TEAM_COLORS } from '../core/teamMode';
import type { MinigameActor } from '../scenes/MinigameArenaBase';
import { box, cyl, mat, sphere, torus } from '../scenes/DecorKit';
import { audioManager, createAdGame, makeLabelSprite, type AdContext } from '../ads/shared';

/**
 * 雙人拼臉大作戰 — 照 Super Mario Party「Making Faces（臉譜吊臂）」還原：
 *
 * 2v2 工廠裡，紅藍兩隊各有一張沒有五官的大臉底圖和一台吊臂，
 * 中間有一張示意圖（目標臉）可以對照。共三輪，每輪吊臂依序吊來
 * 眼睛 → 鼻子 → 嘴巴，每件只有 5 秒：一位隊友只有 ◀▶ 左右按鈕、
 * 另一位只有 ▲▼ 上下按鈕，兩人合力把五官移到跟示意圖一樣的位置，
 * 時間到吊臂自動放下——不能提早放，影子是落點提示。
 * 三輪拼完公布總準確度 %，% 高的隊伍贏。
 *
 * 分數：每件準確度換算成隊伍分（兩位隊友同分），最後再依總準確度加分。
 */

const DURATION = 60;
const FEATURE_TIME = 5;
const ROUNDS = 3;
const FACE_X = [-3.9, 3.9] as const;
const FACE_Y = 3.45;
const FACE_RX = 1.8;
const FACE_RY = 2.05;
const CRANE_Y = 6.55;
const MOVE_SPEED = 2.6;

type FeatureKind = 'eyes' | 'nose' | 'mouth' | 'brows' | 'blush' | 'glasses' | 'hair';
interface PieceSpec {
  kind: FeatureKind;
  label: string;
  style: string;
  x: number;
  y: number;
}
interface TargetFace {
  name: string;
  base: string;
  rx: number;
  ry: number;
  decor: string;
  pieces: PieceSpec[];
}
const piece = (kind: FeatureKind, label: string, style: string, x: number, y: number): PieceSpec =>
  ({ kind, label, style, x, y });

/** 12 meme-style target faces; each match shuffles and uses three. */
const TARGET_FACES: TargetFace[] = [
  { name: '奶蛋', base: '#FFC928', rx: 1.55, ry: 2.15, decor: 'egg', pieces: [
    piece('eyes', '綠豆眼', 'green-dot', 0, 0.62), piece('mouth', '小嘴', 'tiny', 0, 0.08),
    piece('blush', '淡腮紅', 'soft', 0, -0.28)] },
  { name: '蔥娃娃', base: '#FFF7E6', rx: 1.85, ry: 1.95, decor: 'scallion', pieces: [
    piece('eyes', '大橢圓眼', 'big-oval', 0, 0.42), piece('mouth', '微笑嘴', 'smile', 0, -0.48),
    piece('blush', '粉腮紅', 'pink', 0, -0.18)] },
  { name: '眼罩男', base: '#FFD9B3', rx: 1.65, ry: 2.0, decor: 'spiky', pieces: [
    piece('glasses', '黑框眼鏡', 'black-frame', 0, 0.48), piece('eyes', '眼罩圖案', 'sleep-mask', 0, 1.28),
    piece('mouth', '嘟嘴', 'pout', 0, -0.72)] },
  { name: '黃色怪獸', base: '#FFC400', rx: 1.9, ry: 1.85, decor: 'monster', pieces: [
    piece('eyes', '瞇瞇眼', 'sleepy', 0, 0.58), piece('mouth', '吐舌大嘴', 'tongue', 0, -0.42),
    piece('brows', '粗眉毛', 'thick', 0, 1.02)] },
  { name: '皮卡丘梗臉', base: '#FFD21F', rx: 1.8, ry: 1.9, decor: 'pikachu', pieces: [
    piece('hair', '黑瀏海', 'bowl', 0, 1.28), piece('eyes', '梗圖大眼', 'wide-meme', 0, 0.38),
    piece('mouth', '扁扁嘴', 'flat', 0, -0.62)] },
  { name: '牡蠣寶寶', base: '#FFF1D6', rx: 1.75, ry: 1.95, decor: 'oyster', pieces: [
    piece('eyes', '豆豆眼', 'dot', 0, 0.48), piece('mouth', '奶嘴', 'pacifier', 0, -0.35),
    piece('blush', '粉腮紅', 'pink', 0, -0.05)] },
  { name: '鯊魚裝', base: '#DFF4FF', rx: 1.7, ry: 2.0, decor: 'shark', pieces: [
    piece('eyes', '圓圓眼', 'round', 0, 0.45), piece('mouth', '鯊魚牙', 'shark-teeth', 0, -0.55),
    piece('nose', '小鼻子', 'small', 0, -0.08)] },
  { name: '毛毛蟲', base: '#FFE4EC', rx: 1.8, ry: 1.95, decor: 'caterpillar', pieces: [
    piece('eyes', '閃亮眼', 'sparkle', 0, 0.45), piece('blush', '大紅腮紅', 'red', 0, -0.12),
    piece('mouth', '貓貓嘴', 'cat', 0, -0.58)] },
  { name: '黑貓少女', base: '#FFE3C2', rx: 1.65, ry: 2.0, decor: 'cat-ears', pieces: [
    piece('hair', '粉蝴蝶結', 'bow', 0.72, 1.45), piece('eyes', '貓眼', 'cat-eye', 0, 0.45),
    piece('mouth', '小貓嘴', 'cat', 0, -0.55)] },
  { name: '殭屍臉', base: '#B7E4C7', rx: 1.7, ry: 2.05, decor: 'zombie', pieces: [
    piece('brows', '歪眉毛', 'crooked', 0, 0.95), piece('eyes', '無神眼', 'dead', 0, 0.42),
    piece('mouth', '縫線嘴', 'stitched', 0, -0.62)] },
  { name: '芭樂寶寶', base: '#CDEAC0', rx: 1.75, ry: 2.0, decor: 'guava', pieces: [
    piece('eyes', '籽籽眼', 'seed', 0, 0.48), piece('nose', '芭樂鼻', 'round', 0, -0.05),
    piece('mouth', '開心嘴', 'open-smile', 0, -0.62)] },
  { name: '金餃子', base: '#FFD166', rx: 1.95, ry: 1.75, decor: 'dumpling', pieces: [
    piece('eyes', '彎彎眼', 'happy', 0, 0.38), piece('blush', '橘腮紅', 'orange', 0, -0.12),
    piece('mouth', '小小嘴', 'tiny', 0, -0.48)] },
  { name: '彩虹角少女', base: '#FFE3C2', rx: 1.65, ry: 2.0, decor: 'rainbow-horn', pieces: [
    piece('brows', '粉眉毛', 'pink-brow', 0, 0.92), piece('eyes', '星星眼', 'star', 0, 0.42),
    piece('mouth', '愛心嘴', 'heart', 0, -0.58)] },
  { name: '月亮戰士', base: '#FFE9D6', rx: 1.65, ry: 2.0, decor: 'moon', pieces: [
    piece('hair', '金色雙丸子', 'buns', 0, 1.48), piece('eyes', '閃亮眼', 'sparkle', 0, 0.42),
    piece('mouth', '微笑嘴', 'smile', 0, -0.58)] },
];

interface TeamState {
  team: 0 | 1;
  cx: number;
  /** Crane-held feature centre, offset from face centre. */
  pos: THREE.Vector2;
  featureGroup: THREE.Group | null;
  shadow: THREE.Mesh | null;
  trolley: THREE.Mesh;
  cable: THREE.Mesh;
  claw: THREE.Group;
  timerBar: THREE.Mesh;
  label: THREE.Sprite | null;
  accuracy: number[];
  placed: THREE.Group[];
  /** Floor buttons under the two teammates (depress while moving). */
  buttons: THREE.Mesh[];
  aiErr: THREE.Vector2;
  faceMesh: THREE.Mesh;
  decorGroup: THREE.Group | null;
}

export const createTeamFaceScene: MinigameSceneFactory = (options) => {
  const participants: MinigameParticipant[] = options.participants.map((p, i) => ({
    ...p,
    teamIndex: p.teamIndex ?? ((i < 2 ? 0 : 1) as 0 | 1),
    isSolo: false,
  }));
  const teams: TeamState[] = [];
  let featureIdx = 0;
  let roundIdx = 0;
  let phase: 'aim' | 'drop' | 'round-reveal' | 'reveal' = 'aim';
  let phaseTimer = FEATURE_TIME;
  let dropFrom = new THREE.Vector2();
  let announced = false;
  let targetOrder: TargetFace[] = TARGET_FACES.slice(0, ROUNDS);
  let referenceGroup: THREE.Group | null = null;
  let referenceLabel: THREE.Sprite | null = null;
  let referenceHighlight: THREE.Mesh | null = null;
  // Same random start offset for both teams each feature (fair).
  let startOffset = new THREE.Vector2(1.2, 0.9);

  const teammatesOf = (team: 0 | 1) =>
    participants.filter((p) => p.teamIndex === team);
  /** Role: first teammate = horizontal, second = vertical (original split). */
  const roleOf = (p: MinigameParticipant): 'h' | 'v' =>
    teammatesOf((p.teamIndex ?? 0) as 0 | 1).findIndex((q) => q.playerId === p.playerId) === 0
      ? 'h' : 'v';

  const currentTarget = () => targetOrder[Math.min(roundIdx, ROUNDS - 1)];
  const currentPiece = () => currentTarget().pieces[Math.min(featureIdx, 2)];

  function buildFeature(ctx: AdContext, spec: PieceSpec): THREE.Group {
    const { arena } = ctx;
    const g = new THREE.Group();
    const addEye = (x: number, irisColor = '#2563EB', scale = 1, oval = false) => {
      const white = sphere(arena, 0.34 * scale, '#FFFFFF', x, 0, 0, 0.35);
      white.scale.set(oval ? 1.15 : 0.85, oval ? 0.9 : 1.15, 0.45);
      const iris = sphere(arena, 0.16 * scale, irisColor, x, 0.02, 0.13, 0.3);
      iris.scale.set(1, 1.25, 0.5);
      const pupil = sphere(arena, 0.085 * scale, '#172554', x, 0.02, 0.2, 0.3);
      pupil.scale.set(1, 1.3, 0.5);
      g.add(white, iris, pupil);
    };
    if (spec.kind === 'eyes') {
      if (spec.style === 'green-dot' || spec.style === 'dot' || spec.style === 'seed') {
        for (const side of [-1, 1]) {
          const eye = sphere(arena, spec.style === 'dot' ? 0.13 : 0.24,
            spec.style === 'green-dot' ? '#65A30D' : '#172554', side * 0.55, 0, 0.12, 0.3);
          eye.scale.set(1, 1.15, 0.55);
          g.add(eye);
          if (spec.style === 'green-dot') g.add(sphere(arena, 0.11, '#111827', side * 0.55, 0, 0.25, 0.3));
        }
      } else if (spec.style === 'sleepy' || spec.style === 'happy' || spec.style === 'dead') {
        for (const side of [-1, 1]) {
          const lid = torus(arena, 0.3, 0.07, '#334155', side * 0.62, spec.style === 'happy' ? -0.08 : 0.08, 0.12);
          lid.scale.set(1.15, 0.55, 0.5);
          lid.rotation.z = spec.style === 'happy' ? Math.PI : 0;
          g.add(lid);
          if (spec.style === 'dead') {
            const x1 = box(arena, 0.42, 0.07, 0.06, '#334155', side * 0.62, -0.18, 0.14, 0.5);
            x1.rotation.z = 0.7; const x2 = x1.clone(); x2.rotation.z = -0.7; g.add(x1, x2);
          }
        }
      } else if (spec.style === 'sleep-mask') {
        const mask = box(arena, 1.75, 0.62, 0.16, '#F8FAFC', 0, 0, 0.1, 0.55);
        mask.rotation.z = -0.04; g.add(mask);
        for (const side of [-1, 1]) {
          const egg = sphere(arena, 0.2, '#FFFFFF', side * 0.42, 0, 0.22, 0.4);
          egg.scale.set(1.25, 0.8, 0.35);
          g.add(egg, sphere(arena, 0.09, '#FACC15', side * 0.42, 0, 0.32, 0.35));
        }
      } else {
        const iris = spec.style === 'sparkle' ? '#DB2777' : spec.style === 'star' ? '#F59E0B' : '#2563EB';
        for (const side of [-1, 1]) addEye(side * 0.68, iris, spec.style === 'wide-meme' ? 1.2 : 1, spec.style === 'big-oval');
        if (spec.style === 'sparkle' || spec.style === 'star') {
          for (const side of [-1, 1]) g.add(sphere(arena, 0.07, '#FFFFFF', side * 0.58, 0.16, 0.3, 0.25));
        }
        if (spec.style === 'cat-eye') for (const side of [-1, 1]) {
          const lash = box(arena, 0.42, 0.08, 0.06, '#111827', side * 0.92, 0.3, 0.16, 0.5);
          lash.rotation.z = side * 0.45; g.add(lash);
        }
      }
    } else if (spec.kind === 'brows') {
      for (const side of [-1, 1]) {
        const brow = box(arena, 0.68, spec.style === 'thick' ? 0.2 : 0.13, 0.1,
          spec.style === 'pink-brow' ? '#EC4899' : '#3F2A1D', side * 0.62, 0, 0.12, 0.6);
        brow.rotation.z = spec.style === 'crooked' ? side * (side < 0 ? 0.28 : -0.08) : side * -0.1;
        g.add(brow);
      }
    } else if (spec.kind === 'blush') {
      const color = spec.style === 'red' ? '#EF4444' : spec.style === 'orange' ? '#FB923C' : '#F9A8D4';
      for (const side of [-1, 1]) {
        const blush = sphere(arena, spec.style === 'red' ? 0.34 : 0.27, color, side * 1.08, 0, 0.1, 0.65);
        blush.scale.set(1.25, 0.72, 0.28); g.add(blush);
      }
    } else if (spec.kind === 'glasses') {
      for (const side of [-1, 1]) {
        const frame = torus(arena, 0.43, 0.07, '#111827', side * 0.62, 0, 0.16);
        frame.scale.set(1.12, 0.88, 0.55); g.add(frame);
        const temple = box(arena, 0.55, 0.07, 0.06, '#111827', side * 1.28, 0.18, 0.12, 0.5);
        temple.rotation.z = side * -0.12; g.add(temple);
      }
      g.add(box(arena, 0.42, 0.08, 0.06, '#111827', 0, 0.12, 0.16, 0.5));
    } else if (spec.kind === 'hair') {
      if (spec.style === 'bowl') {
        const hair = sphere(arena, 1, '#111827', 0, 0.12, 0.08, 0.6);
        hair.scale.set(1.55, 0.72, 0.42); g.add(hair);
      } else if (spec.style === 'bow') {
        for (const side of [-1, 1]) {
          const wing = sphere(arena, 0.34, '#EC4899', side * 0.34, 0, 0.12, 0.5);
          wing.scale.set(1.25, 0.72, 0.4); wing.rotation.z = side * 0.35; g.add(wing);
        }
        g.add(sphere(arena, 0.18, '#DB2777', 0, 0, 0.2, 0.45));
      } else {
        for (const side of [-1, 1]) g.add(sphere(arena, 0.42, '#FACC15', side * 0.78, 0, 0.08, 0.55));
        const fringe = sphere(arena, 1, '#FACC15', 0, -0.12, 0.04, 0.6);
        fringe.scale.set(1.45, 0.48, 0.4); g.add(fringe);
      }
    } else if (spec.kind === 'nose') {
      const nose = sphere(arena, spec.style === 'small' ? 0.22 : 0.34, '#F2B183', 0, 0, 0.08, 0.5);
      nose.scale.set(0.95, 1.2, 0.75); g.add(nose);
      for (const side of [-1, 1]) g.add(sphere(arena, 0.05, '#B5651D', side * 0.12, -0.22, 0.28, 0.6));
    } else {
      if (spec.style === 'tiny' || spec.style === 'flat' || spec.style === 'pout') {
        const mouth = torus(arena, spec.style === 'tiny' ? 0.28 : 0.42, 0.07, '#9A3412', 0, 0.05, 0.12);
        mouth.scale.set(1.25, spec.style === 'flat' ? 0.28 : 0.55, 0.45);
        mouth.rotation.z = spec.style === 'tiny' ? Math.PI : 0; g.add(mouth);
      } else if (spec.style === 'pacifier') {
        const shield = sphere(arena, 0.42, '#FDE68A', 0, 0, 0.12, 0.45);
        shield.scale.set(1.25, 0.78, 0.35);
        const ring = torus(arena, 0.24, 0.055, '#F59E0B', 0, -0.28, 0.18);
        g.add(shield, ring, sphere(arena, 0.16, '#FFF7ED', 0, 0.02, 0.3, 0.4));
      } else if (spec.style === 'cat' || spec.style === 'smile' || spec.style === 'heart') {
        for (const side of spec.style === 'cat' ? [-1, 1] : [0]) {
          const mouth = torus(arena, 0.34, 0.075, spec.style === 'heart' ? '#EC4899' : '#9A3412', side * 0.3, 0.08, 0.12);
          mouth.scale.set(1.15, 0.72, 0.45); mouth.rotation.z = Math.PI; g.add(mouth);
        }
      } else if (spec.style === 'stitched') {
        g.add(box(arena, 1.05, 0.09, 0.07, '#334155', 0, 0, 0.14, 0.55));
        for (let i = -2; i <= 2; i++) {
          const stitch = box(arena, 0.07, 0.34, 0.06, '#334155', i * 0.24, 0, 0.17, 0.55);
          stitch.rotation.z = 0.35; g.add(stitch);
        }
      } else {
        const inner = sphere(arena, 0.46, '#7F1D1D', 0, -0.02, 0.04, 0.5);
        inner.scale.set(1.3, 0.78, 0.35);
        const lip = torus(arena, 0.52, 0.14, '#B91C1C', 0, 0.08, 0.1);
        lip.scale.set(1.25, 0.85, 0.5); g.add(inner, lip);
        if (spec.style === 'tongue') {
          const tongue = sphere(arena, 0.3, '#FF8FAB', 0, -0.38, 0.18, 0.45);
          tongue.scale.set(0.85, 1.15, 0.4); g.add(tongue);
        }
        if (spec.style === 'shark-teeth') for (let i = -2; i <= 2; i++) {
          const tooth = box(arena, 0.16, 0.24, 0.06, '#FFFFFF', i * 0.22, 0.18, 0.2, 0.35);
          tooth.rotation.z = Math.PI / 4; g.add(tooth);
        } else g.add(box(arena, 0.72, 0.15, 0.07, '#FFFFFF', 0, 0.18, 0.18, 0.35));
      }
    }
    return g;
  }

  function buildDecor(ctx: AdContext, target: TargetFace): THREE.Group {
    const { arena } = ctx;
    const g = new THREE.Group();
    const ear = (x: number, y: number, color: string, sx = 0.5, sy = 0.85) => {
      const m = sphere(arena, 0.36, color, x, y, -0.02, 0.55);
      m.scale.set(sx, sy, 0.38); g.add(m); return m;
    };
    if (target.decor === 'scallion') {
      for (const side of [-1, 1]) {
        const leaf = sphere(arena, 0.55, '#22C55E', side * 1.25, 1.75, -0.08, 0.55);
        leaf.scale.set(0.55, 1.7, 0.35); leaf.rotation.z = side * -0.28; g.add(leaf);
      }
      const curl = torus(arena, 0.42, 0.045, '#16A34A', 0, 1.72, 0.18);
      curl.scale.set(1.35, 0.45, 0.4); g.add(curl);
    } else if (target.decor === 'spiky') {
      for (let i = -3; i <= 3; i++) {
        const spike = box(arena, 0.34, 0.85 - Math.abs(i) * 0.07, 0.3, '#111827', i * 0.38, 1.95, -0.02, 0.6);
        spike.rotation.z = -i * 0.16; g.add(spike);
      }
    } else if (target.decor === 'pikachu') {
      for (const side of [-1, 1]) {
        const e = ear(side * 1.45, 1.75, '#FFD21F', 0.48, 1.85); e.rotation.z = side * -0.48;
        const tip = ear(side * 1.82, 2.38, '#111827', 0.34, 0.72); tip.rotation.z = side * -0.48;
        const cheek = sphere(arena, 0.34, '#EF4444', side * 1.42, -0.42, 0.18, 0.5);
        cheek.scale.set(0.72, 1, 0.3); g.add(cheek);
      }
    } else if (target.decor === 'oyster') {
      const shell = sphere(arena, 1, '#FDE68A', 0, 1.62, -0.08, 0.6);
      shell.scale.set(1.75, 0.62, 0.42); g.add(shell);
      for (let i = -2; i <= 2; i++) g.add(sphere(arena, 0.2, '#FEF3C7', i * 0.55, 1.92 - Math.abs(i) * 0.08, 0.05, 0.5));
    } else if (target.decor === 'shark') {
      const hood = torus(arena, 1.62, 0.34, '#38BDF8', 0, 0.18, -0.05);
      hood.scale.set(1, 1.12, 0.55); g.add(hood);
      const fin = box(arena, 0.18, 0.85, 0.5, '#0284C7', 0, 2.2, -0.05, 0.5);
      fin.rotation.z = 0.25; g.add(fin);
    } else if (target.decor === 'caterpillar') {
      const hood = torus(arena, 1.68, 0.36, '#F9A8D4', 0, 0.15, -0.05);
      hood.scale.set(1, 1.1, 0.55); g.add(hood);
      for (const side of [-1, 1]) {
        const stalk = cyl(arena, 0.045, 0.045, 0.75, '#FFFFFF', side * 0.55, 2.15, 0.05, 8, 0.5);
        stalk.rotation.z = side * -0.25; g.add(stalk, sphere(arena, 0.22, '#FACC15', side * 0.72, 2.55, 0.08, 0.45));
      }
    } else if (target.decor === 'cat-ears') {
      for (const side of [-1, 1]) {
        const e = box(arena, 0.72, 0.85, 0.28, '#111827', side * 1.05, 1.82, -0.02, 0.55);
        e.rotation.z = Math.PI / 4; g.add(e);
        const inner = box(arena, 0.4, 0.48, 0.1, '#F9A8D4', side * 1.05, 1.78, 0.16, 0.5);
        inner.rotation.z = Math.PI / 4; g.add(inner);
      }
      const hair = sphere(arena, 1, '#111827', 0, 1.72, 0.02, 0.6);
      hair.scale.set(1.62, 0.55, 0.42); g.add(hair);
    } else if (target.decor === 'zombie') {
      const scar = box(arena, 0.85, 0.09, 0.06, '#166534', -0.72, 1.35, 0.2, 0.55);
      scar.rotation.z = -0.25; g.add(scar);
      for (let i = 0; i < 4; i++) g.add(box(arena, 0.06, 0.28, 0.05, '#166534', -1.02 + i * 0.22, 1.42 - i * 0.05, 0.22, 0.55));
    } else if (target.decor === 'guava') {
      const leaf = sphere(arena, 0.55, '#16A34A', 0.45, 2.05, 0, 0.55);
      leaf.scale.set(1.25, 0.45, 0.3); leaf.rotation.z = -0.35; g.add(leaf);
      g.add(cyl(arena, 0.07, 0.09, 0.55, '#92400E', 0, 2.05, 0, 8, 0.6));
    } else if (target.decor === 'dumpling') {
      for (let i = -3; i <= 3; i++) {
        const crimp = sphere(arena, 0.34, '#F59E0B', i * 0.48, 1.72 - Math.abs(i) * 0.1, 0.02, 0.55);
        crimp.scale.set(0.8, 0.62, 0.4); crimp.rotation.z = i * 0.18; g.add(crimp);
      }
    } else if (target.decor === 'rainbow-horn') {
      const horn = cyl(arena, 0.08, 0.34, 1.05, '#F9A8D4', 0, 2.25, 0, 12, 0.45);
      g.add(horn);
      for (const side of [-1, 1]) ear(side * 1.62, 0.15, '#FFE3C2');
      const hair = sphere(arena, 1, '#A855F7', 0, 1.72, -0.02, 0.6);
      hair.scale.set(1.62, 0.52, 0.42); g.add(hair);
    } else if (target.decor === 'moon') {
      const crescent = torus(arena, 0.34, 0.11, '#FACC15', 0, 1.28, 0.22);
      crescent.rotation.z = -0.7; g.add(crescent);
    } else if (target.decor === 'monster') {
      for (const side of [-1, 1]) ear(side * 1.82, 0.25, '#F59E0B', 0.45, 0.8);
    }
    return g;
  }

  function rebuildReference(ctx: AdContext): void {
    const { arena } = ctx;
    if (referenceGroup) arena.scene.remove(referenceGroup);
    if (referenceLabel) arena.scene.remove(referenceLabel);
    const target = currentTarget();
    referenceGroup = new THREE.Group();
    const scale = 0.46;
    const face = sphere(arena, 1, target.base, 0, 0, 0, 0.55);
    face.scale.set(target.rx, target.ry, 0.42);
    referenceGroup.add(face, buildDecor(ctx, target));
    for (const spec of target.pieces) {
      const part = buildFeature(ctx, spec);
      part.position.set(spec.x, spec.y, 0.34);
      referenceGroup.add(part);
    }
    referenceHighlight = new THREE.Mesh(
      arena.trackGeometry(new THREE.TorusGeometry(0.72, 0.055, 10, 32)),
      mat(arena, '#EF4444', 0.35, { emissive: '#EF4444', emissiveIntensity: 0.65 }),
    );
    referenceGroup.add(referenceHighlight);
    referenceGroup.scale.setScalar(scale);
    referenceGroup.position.set(0, 4.62, 0);
    arena.scene.add(referenceGroup);
    referenceLabel = makeLabelSprite(arena, `示意圖 · ${target.name}`, '#F59E0B', '#FFFFFF', 1.9);
    referenceLabel.position.set(0, 3.24, 0.65);
    arena.scene.add(referenceLabel);
    updateReferenceHighlight();
  }

  function updateReferenceHighlight(): void {
    if (!referenceHighlight) return;
    const spec = currentPiece();
    referenceHighlight.position.set(spec.x, spec.y, 0.55);
    const wide = spec.kind === 'eyes' || spec.kind === 'blush' || spec.kind === 'glasses' || spec.kind === 'brows';
    referenceHighlight.scale.set(wide ? 1.65 : 1, spec.kind === 'hair' ? 0.72 : 1, 1);
  }

  function applyTargetToTeams(ctx: AdContext): void {
    const target = currentTarget();
    for (const t of teams) {
      (t.faceMesh.material as THREE.MeshStandardMaterial).color.set(target.base);
      t.faceMesh.scale.set(target.rx, target.ry, 0.42);
      if (t.decorGroup) ctx.arena.scene.remove(t.decorGroup);
      t.decorGroup = buildDecor(ctx, target);
      t.decorGroup.position.set(t.cx, FACE_Y, 0.02);
      ctx.arena.scene.add(t.decorGroup);
    }
    rebuildReference(ctx);
  }

  function shadowSize(kind: FeatureKind): [number, number] {
    if (kind === 'eyes' || kind === 'glasses' || kind === 'brows' || kind === 'blush') return [2.15, 1.05];
    if (kind === 'hair') return [2.5, 1.1];
    if (kind === 'mouth') return [1.55, 0.9];
    return [0.8, 0.95];
  }

  function setLabel(ctx: AdContext, t: TeamState, text: string): void {
    if (t.label) ctx.arena.scene.remove(t.label);
    t.label = makeLabelSprite(ctx.arena, text, TEAM_COLORS[t.team], '#FFFFFF', 2.5);
    t.label.position.set(t.cx, 0.98, 1.2);
    ctx.arena.scene.add(t.label);
  }

  function startFeature(ctx: AdContext): void {
    phase = 'aim';
    phaseTimer = FEATURE_TIME;
    const spec = currentPiece();
    const target = spec;
    updateReferenceHighlight();
    // Random start away from the target, identical for both teams.
    const ang = ctx.rng() * Math.PI * 2;
    const dist = 1.15 + ctx.rng() * 0.55;
    startOffset = new THREE.Vector2(
      THREE.MathUtils.clamp(target.x + Math.cos(ang) * dist, -1.45, 1.45),
      THREE.MathUtils.clamp(target.y + Math.sin(ang) * dist * 0.8, -1.55, 1.6),
    );
    for (const t of teams) {
      t.pos.copy(startOffset);
      t.aiErr.set((ctx.rng() - 0.5) * 0.5, (ctx.rng() - 0.5) * 0.5);
      if (t.featureGroup) ctx.arena.scene.remove(t.featureGroup);
      if (t.shadow) ctx.arena.scene.remove(t.shadow);
      t.featureGroup = buildFeature(ctx, spec);
      ctx.arena.scene.add(t.featureGroup);
      const [sw, sh] = shadowSize(spec.kind);
      t.shadow = new THREE.Mesh(
        ctx.arena.trackGeometry(new THREE.CircleGeometry(0.5, 24)),
        mat(ctx.arena, '#172554', 0.9, { transparent: true, opacity: 0.28 }),
      );
      t.shadow.scale.set(sw, sh, 1);
      t.shadow.position.z = 0.32;
      ctx.arena.scene.add(t.shadow);
      setLabel(ctx, t, `${currentTarget().name} · ${spec.label}`);
    }

  }

  function dropFeature(ctx: AdContext): void {
    phase = 'drop';
    phaseTimer = 0.65;
    dropFrom.copy(teams[0]?.pos ?? new THREE.Vector2());
    audioManager.play('tap');
  }

  function landFeature(ctx: AdContext): void {
    const spec = currentPiece();
    const target = spec;
    updateReferenceHighlight();
    for (const t of teams) {
      const dist = t.pos.distanceTo(new THREE.Vector2(target.x, target.y));
      const pct = Math.max(0, Math.min(100, Math.round(100 - dist * 52)));
      t.accuracy.push(pct);
      // Stick it on the face.
      if (t.featureGroup) {
        t.featureGroup.position.set(t.cx + t.pos.x, FACE_Y + t.pos.y, 0.38);
        t.placed.push(t.featureGroup);
        t.featureGroup = null;
      }
      if (t.shadow) { ctx.arena.scene.remove(t.shadow); t.shadow = null; }
      setLabel(ctx, t, `${spec.label} ${pct}%`);
      const points = Math.round(pct / 10);
      for (const p of teammatesOf(t.team)) {
        const actor = ctx.actors.find((a) => a.participant.playerId === p.playerId);
        if (actor) ctx.addScore(actor, points);
      }
      ctx.arena.spawnBurst(
        new THREE.Vector3(t.cx + t.pos.x, FACE_Y + t.pos.y, 0.9),
        pct >= 85 ? '#FFD21F' : TEAM_COLORS[t.team], pct >= 85 ? 22 : 10,
      );
    }
    audioManager.play('score');
    featureIdx += 1;
    if (featureIdx >= currentTarget().pieces.length && roundIdx < ROUNDS - 1) {
      // Round done: show this round's accuracy, then a fresh face.
      phase = 'round-reveal';
      phaseTimer = 1.9;
      const roundTotals = teams.map((t) =>
        Math.round(t.accuracy.slice(-3).reduce((a, b) => a + b, 0) / 3));
      teams.forEach((t, i) => setLabel(ctx, t, `第 ${roundIdx + 1} 輪 ${roundTotals[i]}%`));
      ctx.setStatus(
        `🎭 第 ${roundIdx + 1} 輪完成！紅隊 ${roundTotals[0]}% · 藍隊 ${roundTotals[1]}%`,
        1.8,
      );
    } else if (featureIdx >= currentTarget().pieces.length) {
      phase = 'reveal';
      phaseTimer = 4.5;
      const totals = teams.map((t) =>
        Math.round(t.accuracy.reduce((a, b) => a + b, 0) / t.accuracy.length));
      teams.forEach((t, i) => setLabel(ctx, t, `準確度 ${totals[i]}%`));
      if (!announced) {
        announced = true;
        const winner = totals[0] === totals[1] ? null : totals[0] > totals[1] ? 0 : 1;
        ctx.setStatus(
          winner === null
            ? `🎭 平手！兩隊都是 ${totals[0]}%`
            : `🎭 ${winner === 0 ? '🔴 紅隊' : '🔵 藍隊'} ${totals[winner]}% 勝出！`,
          4,
        );
        // Bonus by total accuracy so the % decides the minigame.
        teams.forEach((t, i) => {
          for (const p of teammatesOf(t.team)) {
            const actor = ctx.actors.find((a) => a.participant.playerId === p.playerId);
            if (actor) ctx.addScore(actor, Math.round(totals[i] / 10));
          }
        });
      }
    } else {
      startFeature(ctx);
    }
  }

  return createAdGame(
    { ...options, participants },
    {
      duration: DURATION,
      camera: { y: 4.35, z: 12.6, lookY: 3.55 },
      stationaryActors: true,
      hideCornerPads: true,
      skyTop: '#93C5FD',
      skyBottom: '#FEF3C7',
      fogColor: '#DBEAFE',
      floorColor: '#E2E8F0',
      floorStripe: '#CBD5E1',
      startTag: '🏗️ 臉譜吊臂：三輪梗圖拼臉，一人只有左右鍵、一人只有上下鍵，看中間示意圖把零件吊到正確位置！',
      objective: () => (phase === 'reveal'
        ? '🎭 總準確度公布！'
        : phase === 'round-reveal'
          ? `🎭 第 ${roundIdx + 1} 輪完成，準備下一張臉！`
          : `🏗️ 第 ${roundIdx + 1}/${ROUNDS} 輪 ${currentTarget().name} · ${currentPiece().label} · ${Math.max(0, Math.ceil(phaseTimer))} 秒後放下`),
      spawnFor: (p) => {
        const team = (p.teamIndex ?? 0) as 0 | 1;
        return [FACE_X[team] + (roleOf(p) === 'h' ? -2.35 : 2.35), 2.6];
      },
      setup: (ctx) => {
        const { arena } = ctx;
        // Factory backdrop: wall panels, pipes, warning stripes.
        const wall = box(arena, 17.5, 8.6, 0.3, '#BFDBFE', 0, 3.9, -1.15, 0.9);
        wall.castShadow = false;
        arena.scene.add(wall);
        for (let i = 0; i < 7; i++) {
          arena.scene.add(box(arena, 0.14, 8.6, 0.1, '#93C5FD', -7.5 + i * 2.5, 3.9, -0.97, 0.9));
        }
        const pipe = cyl(arena, 0.22, 0.22, 17.5, '#64748B', 0, 7.85, -0.8, 12, 0.4);
        pipe.rotation.z = Math.PI / 2;
        arena.scene.add(pipe);
        for (let i = 0; i < 16; i++) {
          const stripe = box(arena, 0.62, 0.34, 0.08, i % 2 ? '#FACC15' : '#334155',
            -8.1 + i * 1.08, 0.32, -0.92, 0.6);
          stripe.rotation.z = 0.5;
          arena.scene.add(stripe);
        }

        ([0, 1] as const).forEach((team) => {
          const cx = FACE_X[team];
          const color = TEAM_COLORS[team];
          // Face board + blank face (ears, hair tuft, cheeks outline only).
          const board = box(arena, 5.5, 6.1, 0.25, team === 0 ? '#FFF1F2' : '#EFF6FF', cx, 3.35, -0.55, 0.85);
          board.castShadow = false;
          arena.scene.add(board);
          arena.scene.add(box(arena, 5.75, 0.3, 0.32, color, cx, 6.5, -0.5, 0.5));
          const face = sphere(arena, 1, '#FFE3C2', cx, FACE_Y, 0, 0.55);
          face.scale.set(FACE_RX, FACE_RY, 0.42);
          arena.scene.add(face);
          // Crane gantry: beam, trolley, cable, claw.
          arena.scene.add(box(arena, 5.9, 0.34, 0.5, '#475569', cx, CRANE_Y + 0.55, 0.75, 0.4));
          for (const side of [-1, 1]) {
            arena.scene.add(box(arena, 0.3, CRANE_Y + 0.4, 0.4, '#64748B',
              cx + side * 2.85, (CRANE_Y + 0.4) / 2, 0.75, 0.45));
          }
          const trolley = box(arena, 0.85, 0.55, 0.75, '#F59E0B', cx, CRANE_Y + 0.2, 0.75, 0.4);
          arena.scene.add(trolley);
          const cable = cyl(arena, 0.035, 0.035, 1, '#334155', cx, CRANE_Y - 0.5, 0.75, 8, 0.4);
          arena.scene.add(cable);
          const claw = new THREE.Group();
          claw.add(box(arena, 0.5, 0.22, 0.4, '#334155', 0, 0, 0, 0.4));
          for (const side of [-1, 1]) {
            const arm = box(arena, 0.1, 0.55, 0.1, '#475569', side * 0.3, -0.32, 0, 0.4);
            arm.rotation.z = side * 0.35;
            claw.add(arm);
          }
          arena.scene.add(claw);
          // 5-second timer bar under the beam.
          const timerTrack = box(arena, 3.4, 0.2, 0.12, '#E2E8F0', cx, 1.42, 0.95, 0.5);
          const timerBar = box(arena, 3.4, 0.22, 0.14, color, cx, 1.42, 0.97, 0.4);
          arena.scene.add(timerTrack, timerBar);
          // Floor buttons the teammates stand on (◀▶ horizontal / ▲▼ vertical).
          const buttons: THREE.Mesh[] = [];
          for (const side of [-1, 1]) {
            const base = cyl(arena, 0.78, 0.9, 0.3, '#475569', cx + side * 2.35, 0.15, 2.6, 20, 0.45);
            const top = cyl(arena, 0.66, 0.72, 0.24, color, cx + side * 2.35, 0.42, 2.6, 20, 0.35);
            arena.scene.add(base, top);
            buttons.push(top);
            const roleLabel = makeLabelSprite(
              arena, side < 0 ? '◀ 左右 ▶' : '▲ 上下 ▼', color, '#FFFFFF', 1.3,
            );
            roleLabel.position.set(cx + side * 2.35, 0.92, 3.45);
            arena.scene.add(roleLabel);
          }
          teams[team] = {
            team, cx, pos: new THREE.Vector2(), featureGroup: null, shadow: null,
            trolley, cable, claw, timerBar, label: null, accuracy: [], placed: [],
            buttons, aiErr: new THREE.Vector2(), faceMesh: face, decorGroup: null,
          };
        });
        // 示意圖 board in the middle; rebuildReference fills it per round.
        const refBoard = box(arena, 2.15, 3.1, 0.22, '#FFFBEB', 0, 4.55, -0.5, 0.85);
        refBoard.castShadow = false;
        arena.scene.add(refBoard);
        arena.scene.add(box(arena, 2.35, 0.24, 0.3, '#F59E0B', 0, 6.2, -0.45, 0.5));
        // Shuffle the 14-face meme library; three different targets per match.
        targetOrder = [...TARGET_FACES]
          .sort(() => ctx.rng() - 0.5)
          .slice(0, ROUNDS);
        applyTargetToTeams(ctx);
        startFeature(ctx);
      },
      steerAi: () => ({ mx: 0, mz: 0 }),
      update: (ctx, dt, elapsed) => {
        if (phase === 'aim') {
          phaseTimer -= dt;
          const target = currentPiece();
          for (const t of teams) {
            let dx = 0;
            let dy = 0;
            for (const p of teammatesOf(t.team)) {
              const role = roleOf(p);
              if (p.controlType === 'human') {
                const stick = ctx.sticks.get(p.playerId) ?? { mx: 0, mz: 0 };
                if (role === 'h') dx += THREE.MathUtils.clamp(stick.mx, -1, 1);
                else dy += -THREE.MathUtils.clamp(stick.mz, -1, 1);
              } else {
                // AI teammate drives its axis toward the target (+error).
                const diff = p.aiDifficulty;
                const errScale = diff === 'hard' ? 0.35 : diff === 'normal' ? 0.8 : 1.4;
                const goal = role === 'h'
                  ? target.x + t.aiErr.x * errScale
                  : target.y + t.aiErr.y * errScale;
                const cur = role === 'h' ? t.pos.x : t.pos.y;
                const move = THREE.MathUtils.clamp((goal - cur) * 2.2, -0.85, 0.85);
                if (role === 'h') dx += move; else dy += move;
              }
              // Button depress + bounce while that teammate pushes.
              const pushing = role === 'h' ? Math.abs(dx) > 0.15 : Math.abs(dy) > 0.15;
              const btn = t.buttons[role === 'h' ? 0 : 1];
              btn.position.y += ((pushing ? 0.3 : 0.42) - btn.position.y) * Math.min(1, dt * 14);
              const actor = ctx.actors.find((a) => a.participant.playerId === p.playerId);
              if (actor) {
                actor.group.position.y = 0.55 + (pushing ? Math.abs(Math.sin(elapsed * 10)) * 0.12 : 0);
                actor.headingYaw = 0;
              }
            }
            t.pos.x = THREE.MathUtils.clamp(t.pos.x + dx * MOVE_SPEED * dt, -1.6, 1.6);
            t.pos.y = THREE.MathUtils.clamp(t.pos.y + dy * MOVE_SPEED * dt, -1.7, 1.75);
          }
          if (phaseTimer <= 0) dropFeature(ctx);
        } else if (phase === 'drop') {
          phaseTimer -= dt;
          if (phaseTimer <= 0) landFeature(ctx);
        } else if (phase === 'round-reveal') {
          phaseTimer -= dt;
          for (const t of teams) {
            t.placed.forEach((g, i) => {
              g.position.y += Math.sin(elapsed * 6 + i) * 0.0009;
            });
          }
          if (phaseTimer <= 0) {
            roundIdx += 1;
            featureIdx = 0;
            for (const t of teams) {
              for (const g of t.placed) ctx.arena.scene.remove(g);
              t.placed = [];
            }
            applyTargetToTeams(ctx);
            startFeature(ctx);
          }
        } else {
          phaseTimer -= dt;
          for (const t of teams) {
            t.placed.forEach((g, i) => {
              g.position.y += Math.sin(elapsed * 6 + i) * 0.0009;
            });
          }
        }

        // Crane + feature + shadow follow each team's aim point.
        for (const t of teams) {
          const fx = t.cx + t.pos.x;
          const fy = FACE_Y + t.pos.y;
          const sway = phase === 'aim' ? Math.sin(elapsed * 2.2 + t.team * 2) * 0.03 : 0;
          t.trolley.position.x = fx;
          const clawY = fy + 0.85;
          t.claw.position.set(fx + sway, clawY, 0.75);
          const cableTop = CRANE_Y - 0.05;
          const cableLen = Math.max(0.15, cableTop - clawY);
          t.cable.scale.y = cableLen;
          t.cable.position.set(fx + sway * 0.5, cableTop - cableLen / 2, 0.75);
          if (t.featureGroup) {
            const dropK = phase === 'drop' ? 1 - Math.max(0, phaseTimer) / 0.65 : 0;
            t.featureGroup.position.set(
              fx + sway * (1 - dropK),
              fy + (phase === 'aim' ? Math.sin(elapsed * 3 + t.team) * 0.03 : 0),
              0.75 - dropK * 0.37,
            );
            t.featureGroup.rotation.z = sway * 1.6 * (1 - dropK);
          }
          if (t.shadow) t.shadow.position.set(fx, fy, 0.32);
          const frac = phase === 'aim' ? Math.max(0, phaseTimer) / FEATURE_TIME : 0;
          t.timerBar.scale.x = Math.max(0.001, frac);
          t.timerBar.position.x = t.cx - 1.7 + (3.4 * frac) / 2;
          t.timerBar.visible = phase === 'aim';
        }
        void dropFrom;
      },
    },
  );
};
