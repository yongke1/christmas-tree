import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { branchRadius, coneY } from '../config';

type Bead = {
  position: THREE.Vector3;
  size: number;
  phase: number;
  warm: boolean;
};

/** Three spirals of small warm-gold light beads — tinsel without the wire look. */
export default function GoldGarlands({ assembled }: { assembled: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const progress = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const beads = useMemo<Bead[]>(() => {
    let seed = 424242;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const list: Bead[] = [];
    const strands = 3;
    const perStrand = 145;

    for (let s = 0; s < strands; s++) {
      const phase = (s / strands) * Math.PI * 2;
      const turns = 4.4 + s * 0.45;
      for (let i = 0; i < perStrand; i++) {
        const u = (i + 0.5) / perStrand;
        const t = 0.05 + u * 0.87;
        const theta = phase + u * Math.PI * 2 * turns;
        const r = branchRadius(t, theta) + 0.17;
        list.push({
          position: new THREE.Vector3(Math.cos(theta) * r, coneY(t), Math.sin(theta) * r),
          size: 0.04 + rng() * 0.022,
          phase: rng() * Math.PI * 2,
          warm: rng() < 0.3,
        });
      }
    }
    return list;
  }, []);

  const geometry = useMemo(() => new THREE.SphereGeometry(1, 8, 6), []);
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffcf7a').multiplyScalar(1.95), toneMapped: false }),
    [],
  );

  const write = (p: number, time: number) => {
    const inst = mesh.current;
    if (!inst) return;
    beads.forEach((bead, i) => {
      const twinkle = 0.7 + 0.3 * Math.sin(time * 1.8 + bead.phase);
      dummy.position.copy(bead.position);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(bead.size * (0.15 + 0.85 * p) * twinkle);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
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
      args={[geometry, material, beads.length]}
      frustumCulled={false}
    />
  );
}
