import * as THREE from 'three';
import type { Gender } from '../game/types';
import { buildFigure } from './figures';

export interface ClinicSceneConfig {
  openSection: Gender;
  bedCount: number;
  secondSectionOpen?: boolean;
  secondBedCount?: number;
}

export interface BedLayout {
  id: string;
  group: THREE.Group;
  center: [number, number, number];
  /** Standing spot beside the bed (south side). */
  therapistPosition: [number, number, number];
  /** Center of the room doorway gap in the front wall. */
  doorwayPosition: [number, number, number];
}

export interface ClinicLayout {
  beds: BedLayout[];
  playerFigure: THREE.Group;
  playerDeskPosition: [number, number, number];
  entranceInsidePosition: [number, number, number];
  exitPosition: [number, number, number];
  receptionFrontPosition: [number, number, number];
  waitingChairPositions: [number, number, number][];
  secondTherapistFigure?: THREE.Group;
  secondTherapistStandbyPosition: [number, number, number];
}

export interface BuiltClinic {
  group: THREE.Group;
  layout: ClinicLayout;
}

interface SectionTheme {
  floor: number;
  main: number;
  dark: number;
  soft: number;
}

const WOMEN_THEME: SectionTheme = {
  floor: 0xfdeef4,
  main: 0xf4a9c3,
  dark: 0xd96f96,
  soft: 0xf9d3e0,
};

const MEN_THEME: SectionTheme = {
  floor: 0xe7f4fa,
  main: 0x9fd3e8,
  dark: 0x4f9dbd,
  soft: 0xc4e5f2,
};

const COLORS = {
  base: 0xf3e6da,
  floor: 0xe9d8c3,
  sharedFloor: 0xf7efe6,
  wall: 0xfff8f1,
  wood: 0xc8a06a,
  woodLight: 0xe3c493,
  white: 0xffffff,
  chair: 0xb8a89a,
  chairDark: 0x8a7968,
  plant: 0x7a9a5b,
  pot: 0xc97c5d,
  mat: 0x9a7b84,
  screen: 0x334155,
  screenGlow: 0xbfe3ef,
  gold: 0xd9a441,
};

const materialCache = new Map<number, THREE.MeshStandardMaterial>();

function material(color: number): THREE.MeshStandardMaterial {
  let cached = materialCache.get(color);
  if (!cached) {
    cached = new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0 });
    materialCache.set(color, cached);
  }
  return cached;
}

type Vec3 = [number, number, number];

interface BoxOptions {
  pickId?: string;
  castShadow?: boolean;
  rotationY?: number;
}

function addBox(
  parent: THREE.Object3D,
  size: Vec3,
  position: Vec3,
  color: number,
  options: BoxOptions = {},
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material(color));
  mesh.position.set(position[0], position[1], position[2]);
  if (options.rotationY !== undefined) {
    mesh.rotation.y = options.rotationY;
  }
  mesh.castShadow = options.castShadow ?? true;
  mesh.receiveShadow = true;
  if (options.pickId) {
    mesh.userData['pickId'] = options.pickId;
  }
  parent.add(mesh);
  return mesh;
}

function addCylinder(
  parent: THREE.Object3D,
  radiusTop: number,
  radiusBottom: number,
  height: number,
  position: Vec3,
  color: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 12),
    material(color),
  );
  mesh.position.set(position[0], position[1], position[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function createLabel(text: string, borderColor: string, width = 1.7, height = 0.42): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable');
  }
  roundedRectPath(ctx, 6, 6, 500, 116, 28);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = borderColor;
  ctx.stroke();
  ctx.fillStyle = '#4a2b36';
  ctx.font = '700 56px system-ui, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 68);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true }),
  );
  return mesh;
}

function buildBed(
  parent: THREE.Object3D,
  position: Vec3,
  theme: SectionTheme,
  pickId: string,
): THREE.Group {
  const bed = new THREE.Group();
  bed.position.set(position[0], position[1], position[2]);
  bed.userData['pickId'] = pickId;

  addBox(bed, [2.3, 0.22, 1.0], [0, 0.32, 0], COLORS.woodLight);
  addBox(bed, [2.15, 0.18, 0.9], [0, 0.52, 0], COLORS.white);
  addBox(bed, [1.25, 0.1, 0.92], [0.42, 0.63, 0], theme.main);
  addBox(bed, [0.55, 0.14, 0.6], [-0.75, 0.66, 0], COLORS.white);
  addBox(bed, [0.12, 0.85, 1.0], [-1.18, 0.55, 0], COLORS.wood);
  for (const x of [-1.05, 1.05]) {
    for (const z of [-0.4, 0.4]) {
      addBox(bed, [0.1, 0.24, 0.1], [x, 0.12, z], COLORS.wood);
    }
  }
  parent.add(bed);
  return bed;
}

/** Therapist scrubs: dark pink for women therapists, dark blue for men therapists, white shoes. */
function buildTherapistFigure(gender: Gender): THREE.Group {
  const scrub = gender === 'female' ? 0x9d3a5c : 0x1f4e79;
  return buildFigure({
    body: scrub,
    legs: scrub,
    skin: gender === 'female' ? 0xf2c9a4 : 0xe8b48c,
    hair: 0x2c211c,
    shoes: 0xf5f5f5,
  }).group;
}

function buildWaitingChair(parent: THREE.Object3D, position: Vec3, pickId: string): THREE.Group {
  const chair = new THREE.Group();
  chair.position.set(position[0], position[1], position[2]);
  chair.userData['pickId'] = pickId;

  addBox(chair, [0.58, 0.09, 0.52], [0, 0.46, 0], COLORS.chair);
  addBox(chair, [0.58, 0.62, 0.09], [0, 0.82, 0.24], COLORS.chair);
  addBox(chair, [0.5, 0.07, 0.44], [0, 0.53, -0.01], COLORS.chairDark);
  for (const x of [-0.24, 0.24]) {
    for (const z of [-0.2, 0.2]) {
      addCylinder(chair, 0.03, 0.03, 0.44, [x, 0.22, z], COLORS.chairDark);
    }
  }
  parent.add(chair);
  return chair;
}

function buildPlant(parent: THREE.Object3D, position: Vec3, scale = 1): void {
  const plant = new THREE.Group();
  plant.position.set(position[0], position[1], position[2]);
  plant.scale.setScalar(scale);
  addCylinder(plant, 0.22, 0.16, 0.34, [0, 0.17, 0], COLORS.pot);
  const trunk = addCylinder(plant, 0.04, 0.05, 0.5, [0, 0.55, 0], COLORS.wood);
  trunk.castShadow = false;
  for (const [x, y, z, r] of [
    [0, 0.95, 0, 0.34],
    [-0.24, 0.78, 0.08, 0.24],
    [0.24, 0.8, -0.06, 0.26],
  ] as const) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), material(COLORS.plant));
    leaf.position.set(x, y, z);
    leaf.castShadow = true;
    plant.add(leaf);
  }
  parent.add(plant);
}

function buildShelf(parent: THREE.Object3D, position: Vec3, accent: number): void {
  const shelf = new THREE.Group();
  shelf.position.set(position[0], position[1], position[2]);
  addBox(shelf, [1.4, 1.5, 0.34], [0, 0.75, 0], COLORS.woodLight);
  for (const y of [0.35, 0.8, 1.25]) {
    addBox(shelf, [1.24, 0.05, 0.38], [0, y, 0.02], COLORS.white);
  }
  const bottleColors = [accent, COLORS.white, accent, COLORS.screenGlow];
  bottleColors.forEach((color, index) => {
    const x = -0.45 + index * 0.3;
    addCylinder(shelf, 0.07, 0.07, 0.22, [x, 0.94, 0.05], color);
    addCylinder(shelf, 0.07, 0.07, 0.18, [x + 0.12, 1.39, 0.05], bottleColors[(index + 1) % 4]);
  });
  parent.add(shelf);
}

function buildRoom(
  parent: THREE.Object3D,
  options: {
    centerX: number;
    theme: SectionTheme;
    label: string;
    labelColor: string;
    active: boolean;
    bedCount: number;
    bedIdStart: number;
  },
): BedLayout[] {
  const { centerX, theme } = options;
  const room = new THREE.Group();
  parent.add(room);

  // Tinted floor zone for the room.
  addBox(room, [5.7, 0.04, 4.9], [centerX, 0.14, -1.55], theme.floor, { castShadow: false });

  // Front wall (z = 1) with a doorway gap, low cutaway height.
  const gapHalf = 0.5;
  const gapCenterX = centerX + (centerX < 0 ? 1.6 : -1.6);
  const leftEnd = centerX - 2.95;
  const rightEnd = centerX + 2.95;
  const wallY = 0.87;
  const wallHeight = 1.5;
  const leftLength = gapCenterX - gapHalf - leftEnd;
  const rightLength = rightEnd - (gapCenterX + gapHalf);
  addBox(room, [leftLength, wallHeight, 0.16], [leftEnd + leftLength / 2, wallY, 1.0], COLORS.wall);
  addBox(room, [rightLength, wallHeight, 0.16], [rightEnd - rightLength / 2, wallY, 1.0], COLORS.wall);
  addBox(room, [leftLength, 0.1, 0.24], [leftEnd + leftLength / 2, 1.66, 1.0], theme.main);
  addBox(room, [rightLength, 0.1, 0.24], [rightEnd - rightLength / 2, 1.66, 1.0], theme.main);

  // Section sign on the front wall, facing the shared area.
  const sign = createLabel(options.label, options.labelColor);
  sign.position.set(centerX + (centerX < 0 ? -0.9 : 0.9), 1.18, 1.1);
  room.add(sign);

  const bedSlots: Vec3[] = [
    [centerX, 0.16, -2.5],
    [centerX, 0.16, -0.45],
  ];
  const bedLayouts: BedLayout[] = [];

  if (options.active) {
    // Open doorway: gathered curtains at both sides.
    for (const side of [-1, 1]) {
      addBox(room, [0.2, 1.3, 0.07], [gapCenterX + side * (gapHalf + 0.08), 0.82, 1.06], theme.dark);
    }
    bedSlots.slice(0, options.bedCount).forEach((slot, index) => {
      const bedGroup = buildBed(room, slot, theme, `bed-${options.bedIdStart + index}`);
      bedLayouts.push({
        id: `bed-${options.bedIdStart + index}`,
        group: bedGroup,
        center: slot,
        therapistPosition: [slot[0] + 0.2, 0.16, slot[2] + 0.95],
        doorwayPosition: [gapCenterX, 0.16, 1.0],
      });
    });
    // Side table next to the first bed.
    addBox(room, [0.5, 0.55, 0.4], [centerX + (centerX < 0 ? 1.55 : -1.55), 0.44, -2.5], COLORS.white);
    addBox(room, [0.56, 0.06, 0.46], [centerX + (centerX < 0 ? 1.55 : -1.55), 0.75, -2.5], COLORS.woodLight);
  } else {
    // Closed room in Level 1: bed inside, but curtain across the doorway
    // and a locked sign (inactive until that section is opened).
    buildBed(room, bedSlots[0], theme, 'bed-locked');
    addBox(room, [gapHalf * 2, 1.3, 0.07], [gapCenterX, 0.82, 1.06], theme.main);
    const locked = createLabel('مغلق', options.labelColor, 0.95, 0.34);
    locked.position.set(gapCenterX, 1.05, 1.16);
    room.add(locked);
  }

  buildShelf(room, [centerX + (centerX < 0 ? 2.2 : -2.2), 0.16, -3.55], theme.dark);
  return bedLayouts;
}

/** Build the whole clinic diorama: entrance + reception + 3 waiting chairs + two rooms. */
export function buildClinic(config: ClinicSceneConfig): BuiltClinic {
  const clinic = new THREE.Group();
  clinic.name = 'clinic';

  // Base slab and floors.
  addBox(clinic, [12.6, 0.35, 8.6], [0, -0.18, 0], COLORS.base, { castShadow: false });
  addBox(clinic, [12, 0.12, 8], [0, 0.06, 0], COLORS.floor, { castShadow: false });
  addBox(clinic, [11.7, 0.03, 2.9], [0, 0.135, 2.55], COLORS.sharedFloor, { castShadow: false });

  // Far walls (north and west) are tall; near walls (south and east) are low stubs
  // so the fixed isometric camera can see inside (cutaway diorama style).
  addBox(clinic, [12, 2.3, 0.18], [0, 1.27, -4], COLORS.wall);
  addBox(clinic, [0.18, 2.3, 8], [-6, 1.27, 0], COLORS.wall);
  addBox(clinic, [0.18, 0.5, 8], [6, 0.37, 0], COLORS.wall);
  // Partition between the two rooms.
  addBox(clinic, [0.16, 1.5, 5], [0, 0.87, -1.5], COLORS.wall);
  addBox(clinic, [0.24, 0.1, 5], [0, 1.66, -1.5], COLORS.woodLight);

  // South wall with the entrance gap.
  addBox(clinic, [9.4, 0.5, 0.18], [-1.3, 0.37, 4], COLORS.wall);
  addBox(clinic, [1.0, 0.5, 0.18], [5.5, 0.37, 4], COLORS.wall);

  // Window with pink curtains on the women's north wall.
  addBox(clinic, [2.3, 1.15, 0.1], [-3, 1.55, -3.88], COLORS.white);
  addBox(clinic, [2.0, 0.9, 0.12], [-3, 1.55, -3.86], COLORS.screenGlow, { castShadow: false });
  addBox(clinic, [0.34, 1.25, 0.14], [-4.2, 1.5, -3.82], WOMEN_THEME.dark);
  addBox(clinic, [0.34, 1.25, 0.14], [-1.8, 1.5, -3.82], WOMEN_THEME.dark);

  // Whiteboard on the men's north wall.
  addBox(clinic, [1.9, 1.05, 0.08], [3, 1.5, -3.88], COLORS.white);
  addBox(clinic, [2.02, 1.17, 0.06], [3, 1.5, -3.92], MEN_THEME.dark, { castShadow: false });

  const womenActive = config.openSection === 'female';
  const secondOpen = config.secondSectionOpen ?? false;
  const womenEnabled = womenActive || secondOpen;
  const menEnabled = !womenActive || secondOpen;
  const womenBedCount = womenEnabled
    ? womenActive
      ? config.bedCount
      : (config.secondBedCount ?? 1)
    : 0;
  const menBedCount = menEnabled
    ? !womenActive
      ? config.bedCount
      : (config.secondBedCount ?? 1)
    : 0;
  const womenBeds = buildRoom(clinic, {
    centerX: -3,
    theme: WOMEN_THEME,
    label: 'قسم النساء',
    labelColor: '#d96f96',
    active: womenEnabled,
    bedCount: womenBedCount,
    bedIdStart: 1,
  });
  const menBeds = buildRoom(clinic, {
    centerX: 3,
    theme: MEN_THEME,
    label: 'قسم الرجال',
    labelColor: '#4f9dbd',
    active: menEnabled,
    bedCount: menBedCount,
    bedIdStart: 1 + womenBedCount,
  });

  let secondTherapistFigure: THREE.Group | undefined;
  let secondTherapistStandbyPosition: [number, number, number] = [3.2, 0.16, -1.55];
  if (secondOpen) {
    const secondCenterX = womenActive ? 3 : -3;
    secondTherapistStandbyPosition = [secondCenterX + 0.2, 0.16, -1.55];
    const secondTherapist = buildTherapistFigure(womenActive ? 'male' : 'female');
    secondTherapist.position.set(...secondTherapistStandbyPosition);
    secondTherapist.rotation.y = Math.PI;
    secondTherapist.userData['pickId'] = 'therapist-2';
    clinic.add(secondTherapist);
    secondTherapistFigure = secondTherapist;
  }

  // Entrance: open door panel, mat, step, and an outside sign.
  const doorGroup = new THREE.Group();
  doorGroup.position.set(3.4, 0.12, 4);
  doorGroup.rotation.y = -2.2;
  doorGroup.userData['pickId'] = 'entrance';
  const doorPanel = addBox(doorGroup, [1.6, 1.7, 0.08], [0.8, 0.85, 0], COLORS.woodLight);
  doorPanel.userData['pickId'] = 'entrance';
  addBox(doorGroup, [0.7, 0.9, 0.1], [0.8, 1.05, 0], COLORS.screenGlow, { castShadow: false });
  clinic.add(doorGroup);
  addBox(clinic, [1.7, 0.04, 1.1], [4.2, 0.15, 3.55], COLORS.mat, { castShadow: false });
  addBox(clinic, [2.4, 0.16, 1.0], [4.2, 0.02, 4.75], COLORS.base, { castShadow: false });
  for (const x of [3.35, 5.05]) {
    addCylinder(clinic, 0.045, 0.045, 1.25, [x, 0.72, 4.8], COLORS.wood);
  }
  const entranceSign = createLabel('المدخل', '#b08968', 1.8, 0.45);
  entranceSign.position.set(4.2, 1.45, 4.82);
  clinic.add(entranceSign);

  // Reception desk just inside the entrance.
  const desk = new THREE.Group();
  desk.position.set(4.05, 0.12, 2.55);
  desk.userData['pickId'] = 'reception';
  addBox(desk, [2.6, 1.0, 0.72], [0, 0.5, 0], COLORS.woodLight);
  addBox(desk, [2.85, 0.09, 0.95], [0, 1.05, 0], COLORS.white);
  addBox(desk, [2.6, 0.55, 0.05], [0, 0.45, 0.39], WOMEN_THEME.soft);
  addBox(desk, [0.08, 0.75, 0.62], [1.32, 0.4, 0], COLORS.wood);
  // Monitor, bell, and a small plant on the desk.
  addBox(desk, [0.62, 0.42, 0.05], [-0.7, 1.42, -0.12], COLORS.screen, { rotationY: Math.PI });
  addBox(desk, [0.52, 0.32, 0.06], [-0.7, 1.42, -0.16], COLORS.screenGlow, {
    rotationY: Math.PI,
    castShadow: false,
  });
  addBox(desk, [0.1, 0.22, 0.1], [-0.7, 1.18, -0.12], COLORS.screen);
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), material(COLORS.gold));
  bell.scale.y = 0.65;
  bell.position.set(0.55, 1.14, 0.15);
  bell.castShadow = true;
  desk.add(bell);
  buildPlant(desk, [1.05, 1.1, -0.1], 0.45);
  clinic.add(desk);
  const receptionSign = createLabel('الاستقبال', '#b08968', 1.5, 0.38);
  // On the desk front, facing the patients (south) — never floating over faces.
  receptionSign.position.set(4.05, 0.57, 2.98);
  clinic.add(receptionSign);

  // Exactly three shared waiting chairs by the entrance wall.
  buildWaitingChair(clinic, [-4.6, 0.12, 3.3], 'waiting-chair-1');
  buildWaitingChair(clinic, [-3.7, 0.12, 3.3], 'waiting-chair-2');
  buildWaitingChair(clinic, [-2.8, 0.12, 3.3], 'waiting-chair-3');
  buildPlant(clinic, [-5.45, 0.12, 3.35], 1.1);
  buildPlant(clinic, [5.5, 0.12, 1.7], 0.9);

  // The player figure behind the desk; patient figures are spawned by the session.
  const therapist = buildTherapistFigure(config.openSection);
  therapist.position.set(4.05, 0.12, 1.85);
  therapist.userData['pickId'] = 'player';
  clinic.add(therapist);

  return {
    group: clinic,
    layout: {
      beds: [...womenBeds, ...menBeds],
      playerFigure: therapist,
      playerDeskPosition: [4.05, 0.12, 1.85],
      entranceInsidePosition: [3.85, 0.16, 4.1],
      exitPosition: [4.55, 0.16, 4.95],
      receptionFrontPosition: [4.05, 0.16, 3.4],
      waitingChairPositions: [
        [-4.6, 0.12, 3.3],
        [-3.7, 0.12, 3.3],
        [-2.8, 0.12, 3.3],
      ],
      secondTherapistFigure,
      secondTherapistStandbyPosition,
    },
  };
}
