import * as THREE from 'three';
import { buildClinic, type ClinicLayout, type ClinicSceneConfig } from './clinic';
import { pickAt } from './pick';

export interface ClinicViewHandlers {
  onPick?: (pickId: string) => void;
  onFrame?: (dtSeconds: number) => void;
}

export interface ClinicView {
  dispose: () => void;
  root: THREE.Group;
  layout: ClinicLayout;
}

/**
 * Create the fixed-isometric Three.js clinic view inside a container element.
 * The loop renders every frame and forwards a clamped dt to onFrame; gameplay
 * logic and figure animation live in the session layer, never in React state.
 */
export function createClinicView(
  container: HTMLElement,
  config: ClinicSceneConfig,
  handlers: ClinicViewHandlers = {},
): ClinicView {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  renderer.domElement.style.display = 'block';

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf8efec);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  const cameraTarget = new THREE.Vector3(0, 0.3, 0);
  const cameraOffset = new THREE.Vector3(11, 10, 11);

  /** Pull the camera back on tall/portrait screens so the whole clinic stays visible. */
  const frameCamera = (aspect: number) => {
    const fit = aspect < 1.15 ? Math.min(2.3, 1.15 / aspect) : 1;
    camera.position.copy(cameraTarget).addScaledVector(cameraOffset, fit);
    camera.lookAt(cameraTarget);
  };

  const hemisphere = new THREE.HemisphereLight(0xfff6ec, 0xd8c8bd, 0.95);
  scene.add(hemisphere);
  const sun = new THREE.DirectionalLight(0xffffff, 1.7);
  sun.position.set(6, 11, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -9;
  sun.shadow.camera.right = 9;
  sun.shadow.camera.top = 9;
  sun.shadow.camera.bottom = -9;
  sun.shadow.camera.far = 30;
  sun.shadow.bias = -0.0004;
  scene.add(sun);

  const { group: clinic, layout } = buildClinic(config);
  scene.add(clinic);

  const pointer = new THREE.Vector2();
  const handlePointerDown = (event: PointerEvent) => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const pickId = pickAt(clinic, camera, pointer);
    if (pickId && handlers.onPick) {
      handlers.onPick(pickId);
    }
  };
  renderer.domElement.addEventListener('pointerdown', handlePointerDown);

  const resize = () => {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width === 0 || height === 0) {
      return;
    }
    renderer.setSize(width, height);
    camera.aspect = width / height;
    frameCamera(camera.aspect);
    camera.updateProjectionMatrix();
  };
  resize();
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);

  let frameId = 0;
  let lastTime = performance.now();
  const animate = () => {
    frameId = requestAnimationFrame(animate);
    const now = performance.now();
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    handlers.onFrame?.(dt);
    renderer.render(scene, camera);
  };
  animate();

  return {
    root: clinic,
    layout,
    dispose: () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      scene.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.geometry.dispose();
          const materials = Array.isArray(node.material) ? node.material : [node.material];
          for (const mat of materials) {
            const standard = mat as THREE.MeshStandardMaterial;
            standard.map?.dispose();
            mat.dispose();
          }
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
