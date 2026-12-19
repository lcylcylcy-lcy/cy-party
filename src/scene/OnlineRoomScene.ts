import * as THREE from 'three';
import { CharacterAnimator } from '../character/animation/CharacterAnimator';
import { createCharacterModel } from '../character/model/CharacterModel';
import type { CharacterModelInstance } from '../character/model/types';
import type { PlayerConfig } from '../players/types';

/**
 * Cozy 3D room for the online lobby: a sofa (2 seats), an armchair and a
 * beanbag. Each joined player sits in their slot's seat wearing their own
 * cosmetics, with a nameplate (P#, name, host crown, ready check) floating
 * above their head. Empty seats stay visible so joining feels like taking
 * a seat in the room.
 */

export type RoomInteractionKind =
  | 'wave' | 'dance' | 'spin' | 'pillow' | 'heart'
  | 'lamp' | 'plant' | 'table' | 'window' | 'sofa';

export interface RoomPick {
  kind: RoomInteractionKind;
  targetSlot?: number;
}

interface RoomSeat {
  slotIndex: number;
  root: THREE.Group;
  character: CharacterModelInstance;
  animator: CharacterAnimator;
  nameplate: THREE.Sprite;
  nameplateKey: string;
  active: boolean;
  playerId: string | null;
  animState: 'idle' | 'joining' | 'leaving';
  animStartMs: number;
  seatPos: THREE.Vector3;
  seatYaw: number;
  bubble: THREE.Sprite;
  actionKind: RoomInteractionKind | null;
  actionStartMs: number;
  actionUntilMs: number;
}

const SEAT_LAYOUT: { pos: [number, number, number]; yaw: number }[] = [
  { pos: [-1.52, 0.2, -0.62], yaw: 0.06 }, // sofa left (host)
  { pos: [-0.44, 0.2, -0.62], yaw: -0.04 }, // sofa right
  { pos: [0.82, 0.2, -0.5], yaw: -0.22 }, // armchair
  { pos: [1.98, 0.14, -0.08], yaw: -0.48 }, // beanbag
];

function mat(color: string, roughness = 0.75): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness });
}

function box(
  w: number, h: number, d: number,
  material: THREE.Material,
  x = 0, y = 0, z = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function roundedBox(
  w: number, h: number, d: number,
  material: THREE.Material,
  x = 0, y = 0, z = 0,
): THREE.Mesh {
  // Squashed sphere reads as a soft cushion at this scale.
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), material);
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cylinder(
  rTop: number, rBottom: number, h: number,
  material: THREE.Material,
  x = 0, y = 0, z = 0,
  segments = 20,
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBottom, h, segments),
    material,
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeNameplateTexture(
  label: string,
  colorHex: string,
  ready: boolean,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const r = 58;
    ctx.beginPath();
    ctx.roundRect(6, 14, 500, 100, r);
    ctx.fillStyle = 'rgba(23,37,84,0.82)';
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = ready ? '#0AC470' : colorHex;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 52px system-ui, "PingFang TC", "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 256, 66, 470);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeEmojiTexture(emoji: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 192; canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.beginPath(); ctx.arc(96, 96, 82, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.94)'; ctx.fill();
    ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(23,37,84,0.14)'; ctx.stroke();
    ctx.font = '104px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(emoji, 96, 102);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const ACTION_EMOJI: Record<RoomInteractionKind, string> = {
  wave: '👋', dance: '🎵', spin: '🌀', pillow: '🛏️', heart: '❤️',
  lamp: '💡', plant: '🌿', table: '🧁', window: '☀️', sofa: '🛋️',
};

interface RoomEffect {
  object: THREE.Object3D;
  kind: 'pillow' | 'floater';
  startMs: number;
  durationMs: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  spin: number;
  targetSlot?: number;
}

interface FurnitureAnim {
  object: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRotZ: number;
  startMs: number;
  strength: number;
}

export class OnlineRoomScene {
  readonly root = new THREE.Group();
  private seats: RoomSeat[] = [];
  private lampLight: THREE.PointLight;
  private effects: RoomEffect[] = [];
  private furnitureAnims: FurnitureAnim[] = [];
  private lampOn = true;
  private lampShadeMat: THREE.MeshStandardMaterial | null = null;
  private raycaster = new THREE.Raycaster();

  constructor() {
    this.root.name = 'OnlineRoom';
    this.root.position.y = -0.55;
    this.root.visible = false;
    this.buildRoom();
    this.lampLight = new THREE.PointLight('#FFD9A0', 6, 7, 1.6);
    this.lampLight.position.set(2.75, 1.85, -1.15);
    this.root.add(this.lampLight);
    this.buildSeats();
  }

  private tag(obj: THREE.Object3D, kind: RoomInteractionKind): THREE.Object3D {
    obj.userData.roomInteract = kind;
    obj.traverse((child) => { child.userData.roomInteract = kind; });
    return obj;
  }

  private buildRoom(): void {
    const g = this.root;

    // Wood floor planks
    const plankA = mat('#C98B5A', 0.85);
    const plankB = mat('#BE7F50', 0.85);
    for (let i = 0; i < 9; i += 1) {
      const plank = box(8.6, 0.1, 0.62, i % 2 ? plankA : plankB, 0, -0.05, -1.9 + i * 0.62);
      plank.castShadow = false;
      g.add(plank);
    }
    // Rug
    const rug = cylinder(1, 1, 0.035, mat('#FF8FA3', 0.95), 0.1, 0.02, 0.55, 36);
    rug.scale.set(2.9, 1, 1.45);
    rug.castShadow = false;
    const rugInner = cylinder(1, 1, 0.04, mat('#FFD6DE', 0.95), 0.1, 0.025, 0.55, 36);
    rugInner.scale.set(2.45, 1, 1.12);
    rugInner.castShadow = false;
    g.add(rug, rugInner);

    // Back + left walls
    const wallMat = mat('#FFE8D6', 0.95);
    const backWall = box(8.6, 4.4, 0.18, wallMat, 0, 2.2, -1.95);
    backWall.castShadow = false;
    const leftWall = box(0.18, 4.4, 5.6, mat('#FFDFC9', 0.95), -4.05, 2.2, 0.6);
    leftWall.castShadow = false;
    const skirting = box(8.6, 0.22, 0.06, mat('#FFFFFF', 0.8), 0, 0.11, -1.84);
    g.add(backWall, leftWall, skirting);

    // Window with sky + curtains (back wall, left)
    const winFrame = box(1.7, 1.9, 0.1, mat('#FFFFFF', 0.6), -2.85, 2.35, -1.83);
    const winSky = box(1.5, 1.7, 0.06, new THREE.MeshBasicMaterial({ color: '#8ED8FF' }), -2.85, 2.35, -1.8);
    const winBarV = box(0.07, 1.7, 0.08, mat('#FFFFFF', 0.6), -2.85, 2.35, -1.78);
    const winBarH = box(1.5, 0.07, 0.08, mat('#FFFFFF', 0.6), -2.85, 2.35, -1.78);
    const curtainMat = mat('#FF6B8A', 0.9);
    const curtainL = roundedBox(0.42, 2.1, 0.22, curtainMat, -3.78, 2.3, -1.72);
    const curtainR = roundedBox(0.42, 2.1, 0.22, curtainMat, -1.92, 2.3, -1.72);
    const sun = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 24),
      new THREE.MeshBasicMaterial({ color: '#FFE066' }),
    );
    sun.position.set(-3.25, 2.75, -1.76);
    [winFrame, winSky, winBarV, winBarH, curtainL, curtainR, sun].forEach((o) => this.tag(o, 'window'));
    g.add(winFrame, winSky, winBarV, winBarH, curtainL, curtainR, sun);

    // Poster frames (back wall, center/right)
    const poster = (x: number, y: number, w: number, h: number, color: string) => {
      const frame = box(w + 0.1, h + 0.1, 0.07, mat('#8A5A33', 0.7), x, y, -1.84);
      const art = box(w, h, 0.05, mat(color, 0.9), x, y, -1.81);
      g.add(frame, art);
    };
    poster(-0.95, 2.6, 0.85, 1.05, '#7ED6C5');
    poster(0.25, 2.75, 0.65, 0.8, '#FFD166');
    poster(1.55, 2.55, 0.95, 0.7, '#C3B2FF');
    // Star on the big poster
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.2),
      new THREE.MeshStandardMaterial({ color: '#FFC414', roughness: 0.25, metalness: 0.5, emissive: '#FFC414', emissiveIntensity: 0.25 }),
    );
    star.position.set(-0.95, 2.62, -1.72);
    star.scale.z = 0.35;
    g.add(star);

    // String lights across the back wall
    const bulbColors = ['#FF6B8A', '#FFD166', '#7ED6C5', '#8ED8FF', '#C3B2FF'];
    for (let i = 0; i < 13; i += 1) {
      const x = -3.6 + i * 0.6;
      const y = 3.62 - Math.sin((i / 12) * Math.PI) * 0.28;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 12, 10),
        new THREE.MeshStandardMaterial({
          color: bulbColors[i % bulbColors.length],
          emissive: bulbColors[i % bulbColors.length],
          emissiveIntensity: 0.9,
          roughness: 0.4,
        }),
      );
      bulb.position.set(x, y, -1.78);
      g.add(bulb);
    }

    // Shelf with books + plant (right)
    const shelfMat = mat('#A9713F', 0.8);
    g.add(box(1.5, 0.08, 0.34, shelfMat, 2.95, 2.15, -1.72));
    g.add(box(1.5, 0.08, 0.34, shelfMat, 2.95, 1.62, -1.72));
    const bookColors = ['#FF2E54', '#1689FF', '#0AC470', '#FFB800', '#7C3AED'];
    bookColors.forEach((c, i) => {
      g.add(box(0.11, 0.42 + (i % 3) * 0.05, 0.24, mat(c, 0.85), 2.42 + i * 0.14, 2.42, -1.72));
    });
    const pot = cylinder(0.13, 0.1, 0.2, mat('#E2725B', 0.85), 3.42, 1.76, -1.72);
    const leaves = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), mat('#3FA66A', 0.9));
    leaves.position.set(3.42, 2.02, -1.72);
    leaves.castShadow = true;
    this.tag(pot, 'plant'); this.tag(leaves, 'plant');
    g.add(pot, leaves);

    // Floor lamp (right corner)
    const lampPole = cylinder(0.035, 0.035, 1.65, mat('#8A5A33', 0.6), 2.78, 0.83, -1.2);
    const lampBase = cylinder(0.2, 0.24, 0.06, mat('#8A5A33', 0.6), 2.78, 0.03, -1.2);
    this.lampShadeMat = new THREE.MeshStandardMaterial({ color: '#FFE3B3', roughness: 0.9, emissive: '#FFC978', emissiveIntensity: 0.55 });
    const lampShade = cylinder(0.24, 0.34, 0.42, this.lampShadeMat, 2.78, 1.82, -1.2);
    [lampPole, lampBase, lampShade].forEach((o) => this.tag(o, 'lamp'));
    g.add(lampPole, lampBase, lampShade);

    // Plant (left corner)
    const bigPot = cylinder(0.3, 0.23, 0.42, mat('#E2725B', 0.85), -3.45, 0.21, -1.25);
    this.tag(bigPot, 'plant');
    g.add(bigPot);
    for (let i = 0; i < 5; i += 1) {
      const leaf = roundedBox(0.2, 0.85, 0.1, mat('#3FA66A', 0.9), -3.45 + Math.sin(i * 1.26) * 0.18, 0.78, -1.25 + Math.cos(i * 1.26) * 0.18);
      leaf.rotation.z = Math.sin(i * 1.26) * 0.45;
      leaf.rotation.x = Math.cos(i * 1.26) * 0.3;
      this.tag(leaf, 'plant');
      g.add(leaf);
    }

    this.buildSofa();
    this.buildArmchair();
    this.buildBeanbag();
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh && !o.userData.roomInteract) {
        const wp = new THREE.Vector3();
        o.getWorldPosition(wp);
        // Sofa / armchair / beanbag zone (before coffee table is added).
        if (wp.y > -0.2 && wp.y < 1.45 && wp.z < 0.15 && wp.x > -2.4 && wp.x < 2.8) {
          o.userData.roomInteract = 'sofa';
        }
      }
    });

    // Coffee table + cups + game box
    const tableMat = mat('#A9713F', 0.75);
    const tableTop = cylinder(0.62, 0.62, 0.07, tableMat, -0.55, 0.42, 0.62, 28);
    tableTop.scale.z = 0.72;
    const tableLeg = cylinder(0.07, 0.1, 0.4, tableMat, -0.55, 0.2, 0.62);
    const cupA = cylinder(0.07, 0.055, 0.12, mat('#FF6B8A', 0.6), -0.82, 0.52, 0.55);
    const cupB = cylinder(0.07, 0.055, 0.12, mat('#38BDF8', 0.6), -0.3, 0.52, 0.72);
    const gameBox = box(0.42, 0.1, 0.32, mat('#FF2E54', 0.7), -0.55, 0.51, 0.62);
    gameBox.rotation.y = 0.3;
    [tableTop, tableLeg, cupA, cupB, gameBox].forEach((o) => this.tag(o, 'table'));
    g.add(tableTop, tableLeg, cupA, cupB, gameBox);
  }

  private buildSofa(): void {
    const g = this.root;
    const sofaMat = mat('#5B8DEF', 0.92);
    const cushionMat = mat('#7AA8F5', 0.95);
    const cx = -0.98;
    const cz = -0.78;
    // Base, back, arms
    g.add(roundedBox(2.35, 0.62, 1.05, sofaMat, cx, 0.28, cz));
    g.add(roundedBox(2.35, 1.05, 0.42, sofaMat, cx, 0.78, cz - 0.42));
    g.add(roundedBox(0.42, 0.78, 1.05, sofaMat, cx - 1.08, 0.52, cz));
    g.add(roundedBox(0.42, 0.78, 1.05, sofaMat, cx + 1.08, 0.52, cz));
    // Seat + back cushions (two seats)
    [-0.54, 0.54].forEach((dx) => {
      g.add(roundedBox(1.0, 0.3, 0.92, cushionMat, cx + dx, 0.46, cz + 0.06));
      const back = roundedBox(0.98, 0.78, 0.3, cushionMat, cx + dx, 0.86, cz - 0.3);
      back.rotation.x = -0.14;
      g.add(back);
    });
    // Throw pillows
    const pillowA = roundedBox(0.42, 0.42, 0.18, mat('#FFD166', 0.95), cx - 0.82, 0.68, cz - 0.14);
    pillowA.rotation.z = 0.35;
    const pillowB = roundedBox(0.42, 0.42, 0.18, mat('#FF8FA3', 0.95), cx + 0.84, 0.68, cz - 0.14);
    pillowB.rotation.z = -0.3;
    g.add(pillowA, pillowB);
    // Feet
    [[-1, -0.4], [1, -0.4], [-1, 0.4], [1, 0.4]].forEach(([dx, dz]) => {
      g.add(cylinder(0.05, 0.04, 0.14, mat('#8A5A33', 0.7), cx + dx, 0.07, cz + dz));
    });
  }

  private buildArmchair(): void {
    const g = this.root;
    const chair = new THREE.Group();
    chair.position.set(0.82, 0, -0.66);
    chair.rotation.y = -0.22;
    const chairMat = mat('#FF9F68', 0.92);
    const cushionMat = mat('#FFB88A', 0.95);
    chair.add(roundedBox(1.05, 0.58, 0.95, chairMat, 0, 0.27, 0));
    chair.add(roundedBox(1.05, 1.0, 0.38, chairMat, 0, 0.76, -0.38));
    chair.add(roundedBox(0.36, 0.72, 0.95, chairMat, -0.5, 0.5, 0));
    chair.add(roundedBox(0.36, 0.72, 0.95, chairMat, 0.5, 0.5, 0));
    chair.add(roundedBox(0.78, 0.28, 0.8, cushionMat, 0, 0.45, 0.05));
    const back = roundedBox(0.76, 0.72, 0.28, cushionMat, 0, 0.84, -0.27);
    back.rotation.x = -0.14;
    chair.add(back);
    [[-0.42, -0.36], [0.42, -0.36], [-0.42, 0.36], [0.42, 0.36]].forEach(([dx, dz]) => {
      chair.add(cylinder(0.045, 0.04, 0.14, mat('#8A5A33', 0.7), dx, 0.07, dz));
    });
    g.add(chair);
  }

  private buildBeanbag(): void {
    const bag = roundedBox(1.15, 0.72, 1.1, mat('#9B7EDE', 0.98), 1.98, 0.3, -0.28);
    bag.rotation.y = -0.48;
    const dent = roundedBox(0.85, 0.4, 0.8, mat('#B79CED', 0.98), 1.98, 0.52, -0.28);
    dent.rotation.y = -0.48;
    this.root.add(bag, dent);
  }

  private buildSeats(): void {
    for (let i = 0; i < 4; i += 1) {
      const layout = SEAT_LAYOUT[i];
      const root = new THREE.Group();
      root.position.set(...layout.pos);
      root.rotation.y = layout.yaw;
      root.visible = false;

      const character = createCharacterModel();
      character.joints.root.scale.setScalar(0.84);
      root.add(character.joints.root);

      const nameplate = new THREE.Sprite(
        new THREE.SpriteMaterial({ transparent: true, depthTest: false }),
      );
      nameplate.scale.set(1.25, 0.31, 1);
      nameplate.position.set(0, 1.42, 0);
      nameplate.renderOrder = 20;
      root.add(nameplate);
      const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, opacity: 0 }));
      bubble.scale.set(0.52, 0.52, 1);
      bubble.position.set(0.48, 1.72, 0.08);
      bubble.renderOrder = 21;
      bubble.visible = false;
      root.add(bubble);
      root.userData.roomSeat = i;

      this.root.add(root);
      this.seats.push({
        slotIndex: i,
        root,
        character,
        animator: new CharacterAnimator(character.joints),
        nameplate,
        nameplateKey: '',
        active: false,
        playerId: null,
        animState: 'idle',
        animStartMs: 0,
        seatPos: new THREE.Vector3(...layout.pos),
        seatYaw: layout.yaw,
        bubble,
        actionKind: null,
        actionStartMs: 0,
        actionUntilMs: 0,
      });
    }
  }

  /** Sync seated players (slot order). Cosmetics + nameplate update live. */
  setPlayers(players: PlayerConfig[], readySlots: boolean[] = []): void {
    const now = performance.now();
    this.seats.forEach((seat, i) => {
      const player = players[i];
      if (player) {
        const wasInactive = !seat.active;
        const changed = seat.playerId !== player.id;
        seat.active = true;
        seat.playerId = player.id;
        seat.root.visible = true;
        seat.character.applyCosmetics(player.cosmeticIds, player.colorHex);

        const ready = i === 0 || Boolean(readySlots[i]);
        const label = `${i === 0 ? '👑 ' : ''}P${i + 1} ${player.name}${ready ? ' ✓' : ''}`;
        const key = `${label}|${player.colorHex}|${ready}`;
        if (key !== seat.nameplateKey) {
          seat.nameplateKey = key;
          const material = seat.nameplate.material as THREE.SpriteMaterial;
          material.map?.dispose();
          material.map = makeNameplateTexture(label, player.colorHex, ready);
          material.needsUpdate = true;
        }

        if (wasInactive || changed) {
          seat.animState = 'joining';
          seat.animStartMs = now;
          seat.animator.setAnimation('sit');
        } else if (seat.animator.getAnimation() !== 'sit' && !seat.animator.isOneShotPlaying() && !seat.actionKind) {
          seat.animator.setAnimation('sit');
        }
      } else if (seat.active) {
        seat.active = false;
        seat.playerId = null;
        seat.animState = 'leaving';
        seat.animStartMs = now;
      } else if (seat.animState !== 'leaving') {
        seat.root.visible = false;
      }
    });
  }


  private showBubble(seat: RoomSeat, kind: RoomInteractionKind, now: number): void {
    const material = seat.bubble.material as THREE.SpriteMaterial;
    material.map?.dispose();
    material.map = makeEmojiTexture(ACTION_EMOJI[kind]);
    material.opacity = 1;
    material.needsUpdate = true;
    seat.bubble.visible = true;
    seat.actionKind = kind;
    seat.actionStartMs = now;
    seat.actionUntilMs = now + (kind === 'dance' ? 2400 : 1700);
  }

  private spawnFloaters(origin: THREE.Vector3, emoji: string, count: number, now: number): void {
    for (let i = 0; i < count; i += 1) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeEmojiTexture(emoji), transparent: true, depthTest: false,
      }));
      sprite.scale.setScalar(0.34 + Math.random() * 0.18);
      sprite.renderOrder = 22;
      const from = origin.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.7, Math.random() * 0.25, 0.25));
      const to = from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.9, 1.05 + Math.random() * 0.45, 0.1));
      sprite.position.copy(from);
      this.root.add(sprite);
      this.effects.push({ object: sprite, kind: 'floater', startMs: now + i * 90, durationMs: 1500, from, to, spin: (Math.random() - 0.5) * 2 });
    }
  }

  private bounceFurniture(kind: RoomInteractionKind, now: number): void {
    const seen = new Set<THREE.Object3D>();
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh && o.userData.roomInteract === kind && !seen.has(o)) {
        seen.add(o);
        if (!this.furnitureAnims.some((a) => a.object === o)) {
          this.furnitureAnims.push({
            object: o, basePos: o.position.clone(), baseRotZ: o.rotation.z,
            startMs: now + seen.size * 35, strength: kind === 'sofa' ? 0.055 : 0.085,
          });
        }
      }
    });
  }

  /** Play a synced lobby interaction for a seated player. */
  playInteraction(slot: number, kind: RoomInteractionKind, targetSlot?: number): void {
    const seat = this.seats[slot];
    if (!seat?.active) return;
    const now = performance.now();
    this.showBubble(seat, kind, now);
    const origin = seat.seatPos.clone().add(new THREE.Vector3(0, 1.05, 0.25));

    if (kind === 'wave') seat.animator.playOneShot('wave', 1.6, 'sit');
    else if (kind === 'dance') seat.animator.playOneShot('celebrate', 2.4, 'sit');
    else if (kind === 'spin') seat.animator.playOneShot('celebrate', 1.7, 'sit');
    else if (kind === 'heart') {
      seat.animator.playOneShot('wave', 1.5, 'sit');
      this.spawnFloaters(origin, '❤️', 8, now);
      this.seats.forEach((other) => {
        if (other.active && other.slotIndex !== slot) {
          this.spawnFloaters(other.seatPos.clone().add(new THREE.Vector3(0, 1.15, 0.25)), '💗', 2, now + 180);
        }
      });
    } else if (kind === 'pillow') {
      seat.animator.playOneShot('use-item', 1.05, 'sit');
      const occupied = this.seats.filter((x) => x.active && x.slotIndex !== slot);
      const target = this.seats[targetSlot ?? -1]?.active && targetSlot !== slot
        ? this.seats[targetSlot as number]
        : occupied[Math.floor(Math.random() * Math.max(1, occupied.length))] ?? this.seats[(slot + 1) % 4];
      const pillow = roundedBox(0.52, 0.34, 0.18, mat('#FFF7ED', 0.98));
      const stripe = roundedBox(0.54, 0.1, 0.19, mat('#FF8FA3', 0.95));
      pillow.add(stripe);
      pillow.position.copy(origin);
      this.root.add(pillow);
      this.effects.push({
        object: pillow, kind: 'pillow', startMs: now, durationMs: 780,
        from: origin, to: target.seatPos.clone().add(new THREE.Vector3(0, 1.02, 0.28)),
        spin: 9, targetSlot: target.slotIndex,
      });
    } else {
      seat.animator.playOneShot(kind === 'lamp' ? 'surprise' : 'wave', 1.35, 'sit');
      this.bounceFurniture(kind, now);
      if (kind === 'lamp') {
        this.lampOn = !this.lampOn;
        this.lampLight.intensity = this.lampOn ? 6 : 0.7;
        if (this.lampShadeMat) this.lampShadeMat.emissiveIntensity = this.lampOn ? 0.55 : 0.04;
        if (this.lampOn) this.spawnFloaters(new THREE.Vector3(2.78, 1.9, -0.9), '✨', 6, now);
      } else if (kind === 'plant') this.spawnFloaters(new THREE.Vector3(-3.35, 1.25, -0.95), '🍃', 6, now);
      else if (kind === 'table') this.spawnFloaters(new THREE.Vector3(-0.55, 0.85, 0.85), '✨', 6, now);
      else if (kind === 'window') this.spawnFloaters(new THREE.Vector3(-2.85, 2.45, -1.45), '☀️', 5, now);
      else if (kind === 'sofa') {
        this.seats.forEach((other) => {
          if (other.active) other.animator.playOneShot('surprise', 0.85, 'sit');
        });
      }
    }
  }

  /** Raycast a tap in the room: furniture kind, or a seat to send hearts to. */
  pick(camera: THREE.Camera, ndc: THREE.Vector2): RoomPick | null {
    if (!this.root.visible) return null;
    this.raycaster.setFromCamera(ndc, camera);
    const hits = this.raycaster.intersectObject(this.root, true);
    for (const hit of hits) {
      let obj: THREE.Object3D | null = hit.object;
      while (obj) {
        if (typeof obj.userData.roomSeat === 'number') {
          return { kind: 'heart', targetSlot: obj.userData.roomSeat as number };
        }
        if (typeof obj.userData.roomInteract === 'string') {
          return { kind: obj.userData.roomInteract as RoomInteractionKind };
        }
        obj = obj.parent;
      }
    }
    return null;
  }

  update(dt: number, nowMs: number): void {
    if (!this.root.visible) return;
    for (const seat of this.seats) {
      if (!seat.root.visible) continue;
      if (seat.animState === 'joining') {
        // Hop in from above and settle onto the seat.
        const t = Math.min(1, (nowMs - seat.animStartMs) / 520);
        const ease = 1 - Math.pow(1 - t, 3);
        const hop = Math.sin(t * Math.PI) * 0.55;
        seat.root.position.set(
          seat.seatPos.x,
          seat.seatPos.y + (1 - ease) * 0.7 + hop * 0.4,
          seat.seatPos.z,
        );
        seat.character.joints.root.scale.setScalar(0.84 * (0.4 + 0.6 * ease));
        if (t >= 1) {
          seat.animState = 'idle';
          seat.root.position.copy(seat.seatPos);
          seat.character.joints.root.scale.setScalar(0.84);
        }
      } else if (seat.animState === 'leaving') {
        const t = Math.min(1, (nowMs - seat.animStartMs) / 380);
        seat.root.position.set(
          seat.seatPos.x,
          seat.seatPos.y + Math.sin(t * Math.PI * 0.8) * 0.6,
          seat.seatPos.z,
        );
        seat.character.joints.root.scale.setScalar(0.84 * (1 - t * 0.9));
        if (t >= 1) {
          seat.animState = 'idle';
          seat.root.visible = false;
          seat.root.position.copy(seat.seatPos);
          seat.character.joints.root.scale.setScalar(0.84);
        }
      }
      if (seat.actionKind) {
        const elapsed = nowMs - seat.actionStartMs;
        const remaining = seat.actionUntilMs - nowMs;
        if (remaining <= 0) {
          seat.actionKind = null;
          seat.bubble.visible = false;
          seat.root.position.copy(seat.seatPos);
          seat.root.rotation.y = seat.seatYaw;
          seat.root.rotation.z = 0;
        } else {
          const fade = Math.min(1, remaining / 260);
          (seat.bubble.material as THREE.SpriteMaterial).opacity = fade;
          seat.bubble.position.y = 1.72 + Math.sin(elapsed / 150) * 0.045;
          if (seat.animState === 'idle') {
            if (seat.actionKind === 'dance') {
              seat.root.position.y = seat.seatPos.y + Math.abs(Math.sin(elapsed / 145)) * 0.16;
              seat.root.rotation.z = Math.sin(elapsed / 145) * 0.13;
              seat.root.rotation.y = seat.seatYaw + Math.sin(elapsed / 290) * 0.28;
            } else if (seat.actionKind === 'spin') {
              const t = Math.min(1, elapsed / 1250);
              seat.root.rotation.y = seat.seatYaw + t * Math.PI * 2;
              seat.root.position.y = seat.seatPos.y + Math.sin(t * Math.PI) * 0.22;
            }
          }
        }
      }
      seat.animator.update(dt);
    }

    // Projectiles + floating emoji.
    this.effects = this.effects.filter((effect) => {
      const t = (nowMs - effect.startMs) / effect.durationMs;
      if (t < 0) { effect.object.visible = false; return true; }
      effect.object.visible = true;
      if (t >= 1) {
        if (effect.kind === 'pillow' && effect.targetSlot !== undefined) {
          const target = this.seats[effect.targetSlot];
          if (target?.active) {
            target.animator.playOneShot('surprise', 0.9, 'sit');
            this.showBubble(target, 'pillow', nowMs);
            this.spawnFloaters(effect.to, '🪶', 6, nowMs);
          }
        }
        this.root.remove(effect.object);
        effect.object.traverse((o) => {
          if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
          if (o instanceof THREE.Sprite) { o.material.map?.dispose(); o.material.dispose(); }
        });
        return false;
      }
      const pos = effect.from.clone().lerp(effect.to, t);
      if (effect.kind === 'pillow') pos.y += Math.sin(t * Math.PI) * 0.75;
      effect.object.position.copy(pos);
      effect.object.rotation.z = effect.spin * t;
      if (effect.object instanceof THREE.Sprite) {
        effect.object.material.opacity = Math.min(1, (1 - t) * 2.4);
        effect.object.material.rotation = effect.spin * t * 0.35;
      }
      return true;
    });

    // Furniture bounce/wiggle.
    this.furnitureAnims = this.furnitureAnims.filter((anim) => {
      const t = (nowMs - anim.startMs) / 850;
      if (t < 0) return true;
      if (t >= 1) {
        anim.object.position.copy(anim.basePos);
        anim.object.rotation.z = anim.baseRotZ;
        return false;
      }
      const wave = Math.sin(t * Math.PI * 3) * (1 - t);
      anim.object.position.y = anim.basePos.y + Math.abs(wave) * anim.strength;
      anim.object.rotation.z = anim.baseRotZ + wave * 0.045;
      return true;
    });
  }

  dispose(): void {
    this.seats.forEach((seat) => {
      seat.character.dispose();
      const material = seat.nameplate.material as THREE.SpriteMaterial;
      material.map?.dispose();
      material.dispose();
    });
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const material = obj.material as THREE.Material | THREE.Material[];
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else material.dispose();
      }
    });
  }
}
