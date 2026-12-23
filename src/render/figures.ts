import * as THREE from 'three';

export interface FigureColors {
  body: number;
  legs: number;
  skin: number;
  hair: number;
}

export interface FigureBuild {
  group: THREE.Group;
  /** Hip pivots: rotation.x -90° bends the thigh forward (sitting). */
  hipPivots: THREE.Group[];
  /** Knee pivots: rotation.x +90° (with hip bent) brings the shin down. */
  kneePivots: THREE.Group[];
}

export interface FigureOptions {
  /** Therapists get a white coat, a teal cap and a chest badge to stand out from patients. */
  therapist?: boolean;
}

const DEFAULT_COLORS: FigureColors = {
  body: 0x7a8a99,
  legs: 0x5b4a52,
  skin: 0xf2c9a4,
  hair: 0x4a3428,
};

/** Simple low-poly person built from primitives; origin at the floor, articulated legs. */
export function buildFigure(
  colors: FigureColors = DEFAULT_COLORS,
  options: FigureOptions = {},
): FigureBuild {
  const group = new THREE.Group();
  const material = (color: number) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0 });

  const hipPivots: THREE.Group[] = [];
  const kneePivots: THREE.Group[] = [];
  for (const x of [-0.11, 0.11]) {
    const hip = new THREE.Group();
    hip.position.set(x, 0.52, 0);

    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.26, 0.15), material(colors.legs));
    thigh.position.y = -0.13;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.26;
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.14), material(colors.legs));
    shin.position.y = -0.11;
    shin.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.22), material(colors.legs));
    foot.position.set(0, -0.23, 0.04);
    foot.castShadow = true;
    knee.add(shin, foot);

    hip.add(knee);
    group.add(hip);
    hipPivots.push(hip);
    kneePivots.push(knee);
  }

  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.23, 0.58, 10),
    material(colors.body),
  );
  torso.position.y = 0.79;
  torso.castShadow = true;
  group.add(torso);

  const armGeometry = new THREE.CylinderGeometry(0.05, 0.045, 0.52, 8);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(armGeometry, material(colors.body));
    arm.position.set(side * 0.27, 0.82, 0);
    arm.rotation.z = side * 0.12;
    arm.castShadow = true;
    group.add(arm);
  }

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), material(colors.skin));
  head.position.y = 1.3;
  head.castShadow = true;
  group.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), material(colors.hair));
  hair.scale.set(1, 0.72, 1);
  hair.position.set(0, 1.4, -0.03);
  hair.castShadow = true;
  group.add(hair);

  if (options.therapist) {
    const accent = material(0x0f766e);
    // Teal cap.
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.1, 16), accent);
    cap.position.y = 1.53;
    cap.castShadow = true;
    group.add(cap);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.18), accent);
    brim.position.set(0, 1.5, 0.2);
    brim.castShadow = true;
    group.add(brim);
    // White coat panel and a small chest badge on the front (+z).
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.5, 0.03), material(0xf5f5f5));
    panel.position.set(0, 0.79, 0.21);
    group.add(panel);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.04), material(0xd96f96));
    badge.position.set(0, 0.9, 0.225);
    group.add(badge);
  }

  return { group, hipPivots, kneePivots };
}
