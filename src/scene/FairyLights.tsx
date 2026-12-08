import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CONFIG, branchRadius, coneY } from '../config';

type Bulb = {
  chaos: THREE.Vector3;
  target: THREE.Vector3;
  color: THREE.Color;
  phase: number;
  speed: number;
  size: number;
  delay: number;
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 0.5 * Math.pow(2 * t - 2, 3) + 1);

export default function FairyLights({ assembled }: { assembled: boolean }) {
  const count = CONFIG.counts.lights;
  const mesh = useRef<THREE.InstancedMesh>(null);
  const progress = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const bulbs = useMemo<Bulb[]>(() => {
    let seed = 4242;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const strands = 6;
    const turns = 7.4;
    const list: Bulb[] = [];
    for (let i = 0; i < count; i++) {
      const strand = i % strands;
      const t = 0.02 + (Math.floor(i / strands) / (count / strands)) * 0.94;
      const theta = t * turns * Math.PI * 2 + (strand / strands) * Math.PI * 2 + rng() * 0.06;
      const r = branchRadius(t, theta) + 0.22 + rng() * 0.12;
      const target = new THREE.Vector3(
        Math.cos(theta) * r,
        coneY(t) + (rng() - 0.5) * 0.12,
        Math.sin(theta) * r,
      );
      const chaos = new THREE.Vector3((rng() - 0.5) * 34, (rng() - 0.5) * 26, (rng() - 0.5) * 34);
      const hex = CONFIG.colors.bulbs[Math.floor(rng() * CONFIG.colors.bulbs.length)];
      list.push({
        chaos,
        target,
        color: new THREE.Color(hex),
        phase: rng() * Math.PI * 2,
        speed: 1.4 + rng() * 2.6,
        size: 0.10 + rng() * 0.075,
        delay: rng(),
      });
    }
    return list;
  }, [count]);

  const geometry = useMemo(() => new THREE.SphereGeometry(1, 10, 10), []);
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
    [],
  );
  const scratch = useMemo(() => new THREE.Color(), []);

  const write = (p: number, time: number) => {
    const inst = mesh.current;
    if (!inst) return;
    bulbs.forEach((b, i) => {
      const local01 = clamp01((p - b.delay * 0.25) / (1 - b.delay * 0.25));
      const e = easeInOutCubic(local01);
      dummy.position.lerpVectors(b.chaos, b.target, e);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(b.size * (0.45 + 0.55 * e));

      // twinkle: brightness pulse, strongest once assembled
      const pulse = 0.5 + 0.5 * Math.sin(time * b.speed + b.phase);
      const intensity = (0.35 + pulse * 1.9) * (0.28 + 0.72 * e) + 0.08;
      scratch.copy(b.color).multiplyScalar(intensity);
      inst.setColorAt(i, scratch);

      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  };

  useLayoutEffect(() => {
    write(0, 0);
  }, []);

  useFrame((state, delta) => {
    progress.current = THREE.MathUtils.damp(progress.current, assembled ? 1 : 0, 2.6, delta);
    write(progress.current, state.clock.elapsedTime);
  });

  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, material, count]}
      frustumCulled={false}
    />
  );
}
