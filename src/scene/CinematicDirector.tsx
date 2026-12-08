import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { PerspectiveCamera } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';

type Shot = {
  name: string;
  duration: number;
  fov: number;
  /** optional Dutch angle, radians */
  roll?: number;
  at: (t: number, position: THREE.Vector3, target: THREE.Vector3) => void;
};

const SHOTS: Shot[] = [
  {
    name: 'wide',
    duration: 8,
    fov: 38,
    at(t, p, q) {
      p.set(Math.sin(t * 0.09) * 7, 4.5 + Math.sin(t * 0.06) * 1.2, 64);
      q.set(0, -1, 0);
    },
  },
  {
    name: 'macro',
    duration: 7,
    fov: 38,
    roll: 0.055,
    at(t, p, q) {
      // right up against the ornaments, drifting slowly
      p.set(8.5 + Math.sin(t * 0.35) * 0.8, 4.2 + Math.cos(t * 0.3) * 0.5, 13);
      q.set(0, 3.2, 0);
    },
  },
  {
    name: 'spin',
    duration: 8,
    fov: 40,
    at(t, p, q) {
      // fast full orbit — about one turn every 11 seconds of shot time
      const a = t * 0.55 + 0.4;
      p.set(Math.cos(a) * 27, 6.5 + Math.sin(t * 0.6) * 0.8, Math.sin(a) * 27);
      q.set(0, 0.5, 0);
    },
  },
  {
    name: 'hero',
    duration: 7,
    fov: 50,
    roll: -0.05,
    at(t, p, q) {
      p.set(Math.sin(t * 0.12) * 2.5, -8.5, 24);
      q.set(0, 4.2, 0);
    },
  },
  {
    name: 'side',
    duration: 7,
    fov: 42,
    roll: 0.04,
    at(t, p, q) {
      p.set(-20 + Math.sin(t * 0.1) * 2.5, 5.5, 16);
      q.set(0, 2, 0);
    },
  },
  {
    name: 'sky',
    duration: 9,
    fov: 58,
    at(t, p, q) {
      p.set(0, 5.5, 15);
      q.set(Math.sin(t * 0.1) * 4, 21, -18);
    },
  },
];

/**
 * Idle "film" mode: gently moves the camera through a small set of shots
 * (wide / close-up / orbit / low angle / side / night sky). Whenever the user
 * touches the page the director stops and OrbitControls takes over again.
 */
export default function CinematicDirector({
  active,
  controls,
}: {
  active: boolean;
  controls: React.MutableRefObject<OrbitControlsImpl | null>;
}) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const index = useRef(0);
  const elapsed = useRef(0);
  const position = useMemo(() => new THREE.Vector3(), []);
  const target = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    if (!active) return;
    elapsed.current += delta;
    const shot = SHOTS[index.current];
    if (elapsed.current > shot.duration) {
      elapsed.current = 0;
      index.current = (index.current + 1) % SHOTS.length;
    }
    const current = SHOTS[index.current];

    current.at(elapsed.current, position, target);

    // tiny hand-held drift so the move never feels mechanical
    const t = state.clock.elapsedTime;
    position.x += Math.sin(t * 0.7) * 0.18;
    position.y += Math.cos(t * 0.53) * 0.14;

    const ease = 1 - Math.exp(-1.35 * delta);
    camera.position.lerp(position, ease);

    const orbit = controls.current;
    if (orbit) {
      orbit.target.lerp(target, ease);
      camera.lookAt(orbit.target);
    } else {
      camera.lookAt(target);
    }

    if (current.roll) camera.rotateZ(current.roll);

    camera.fov = THREE.MathUtils.damp(camera.fov, current.fov, 1.35, delta);
    camera.updateProjectionMatrix();
  });

  return null;
}
