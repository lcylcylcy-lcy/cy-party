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

export class OnlineRoomScene {
  readonly root = new THREE.Group();
  private seats: RoomSeat[] = [];
  private lampLight: THREE.PointLight;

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
    g.add(pot, leaves);

    // Floor lamp (right corner)
    const lampPole = cylinder(0.035, 0.035, 1.65, mat('#8A5A33', 0.6), 2.78, 0.83, -1.2);
    const lampBase = cylinder(0.2, 0.24, 0.06, mat('#8A5A33', 0.6), 2.78, 0.03, -1.2);
    const lampShade = cylinder(
      0.24, 0.34, 0.42,
      new THREE.MeshStandardMaterial({ color: '#FFE3B3', roughness: 0.9, emissive: '#FFC978', emissiveIntensity: 0.55 }),
      2.78, 1.82, -1.2,
    );
    g.add(lampPole, lampBase, lampShade);

    // Plant (left corner)
    const bigPot = cylinder(0.3, 0.23, 0.42, mat('#E2725B', 0.85), -3.45, 0.21, -1.25);
    g.add(bigPot);
    for (let i = 0; i < 5; i += 1) {
      const leaf = roundedBox(0.2, 0.85, 0.1, mat('#3FA66A', 0.9), -3.45 + Math.sin(i * 1.26) * 0.18, 0.78, -1.25 + Math.cos(i * 1.26) * 0.18);
      leaf.rotation.z = Math.sin(i * 1.26) * 0.45;
      leaf.rotation.x = Math.cos(i * 1.26) * 0.3;
      g.add(leaf);
    }

    this.buildSofa();
    this.buildArmchair();
    this.buildBeanbag();

    // Coffee table + cups + game box
    const tableMat = mat('#A9713F', 0.75);
    const tableTop = cylinder(0.62, 0.62, 0.07, tableMat, -0.55, 0.42, 0.62, 28);
    tableTop.scale.z = 0.72;
    const tableLeg = cylinder(0.07, 0.1, 0.4, tableMat, -0.55, 0.2, 0.62);
    const cupA = cylinder(0.07, 0.055, 0.12, mat('#FF6B8A', 0.6), -0.82, 0.52, 0.55);
    const cupB = cylinder(0.07, 0.055, 0.12, mat('#38BDF8', 0.6), -0.3, 0.52, 0.72);
    const gameBox = box(0.42, 0.1, 0.32, mat('#FF2E54', 0.7), -0.55, 0.51, 0.62);
    gameBox.rotation.y = 0.3;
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
        } else if (seat.animator.getAnimation() !== 'sit') {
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
      seat.animator.update(dt);
    }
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
