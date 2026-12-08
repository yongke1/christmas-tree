import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CONFIG, branchRadius, coneY } from '../config';

type Item = {
  chaos: THREE.Vector3;
  target: THREE.Vector3;
  chaosQuat: THREE.Quaternion;
  targetQuat: THREE.Quaternion;
  scale: number;
  delay: number;
  color: THREE.Color;
  phase: number;
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 0.5 * Math.pow(2 * t - 2, 3) + 1);

const TYPES = 3; // 0 gift box · 1 bauble · 2 candy cane

export default function Gifts({ assembled }: { assembled: boolean }) {
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const progress = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const byType = useMemo<Item[][]>(() => {
    let seed = 99;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const buckets: Item[][] = [[], [], []];

    for (let i = 0; i < CONFIG.counts.gifts; i++) {
      const type = i % TYPES;
      const t = 0.03 + Math.pow(rng(), 0.85) * 0.55;
      const theta = rng() * Math.PI * 2;
      const r = branchRadius(t, theta) * (0.9 + rng() * 0.1);
      const target = new THREE.Vector3(
        Math.cos(theta) * r,
        coneY(t) + (type === 2 ? 0.28 : 0.14),
        Math.sin(theta) * r,
      );
      const chaos = new THREE.Vector3((rng() - 0.5) * 32, (rng() - 0.5) * 24, (rng() - 0.5) * 32);

      const targetQuat = new THREE.Quaternion();
      if (type === 0) {
        // boxes sit flat, rotated a little around the trunk
        targetQuat.setFromEuler(new THREE.Euler(0, rng() * Math.PI, 0));
      } else if (type === 1) {
        targetQuat.setFromEuler(new THREE.Euler(rng() * 0.6, rng() * Math.PI, rng() * 0.6));
      } else {
        targetQuat.setFromEuler(new THREE.Euler(0, rng() * Math.PI, (rng() - 0.5) * 0.6));
      }

      const hex =
        type === 0
          ? CONFIG.colors.gifts[Math.floor(rng() * CONFIG.colors.gifts.length)]
          : type === 1
            ? CONFIG.colors.gifts[Math.floor(rng() * CONFIG.colors.gifts.length)]
            : rng() > 0.45
              ? '#f7f1e6'
              : '#c0392b';

      const scale =
        type === 0 ? 0.32 + rng() * 0.34 : type === 1 ? 0.22 + rng() * 0.2 : 0.2 + rng() * 0.16;

      buckets[type].push({
        chaos,
        target,
        chaosQuat: new THREE.Quaternion().setFromEuler(
          new THREE.Euler(rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2),
        ),
        targetQuat,
        scale,
        delay: rng(),
        color: new THREE.Color(hex),
        phase: rng() * Math.PI * 2,
      });
    }
    return buckets;
  }, []);

  const geometries = useMemo(
    () => [
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.SphereGeometry(0.5, 20, 16),
      new THREE.CylinderGeometry(0.07, 0.07, 1, 8),
    ],
    [],
  );

  const materials = useMemo(
    () => [
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55, metalness: 0.15, envMapIntensity: 1.1 }),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.12, metalness: 0.9, envMapIntensity: 1.6 }),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, metalness: 0.1, envMapIntensity: 1.0 }),
    ],
    [],
  );

  const write = (p: number, time: number) => {
    byType.forEach((items, type) => {
      const inst = refs.current[type];
      if (!inst) return;
      items.forEach((item, i) => {
        const local01 = clamp01((p - item.delay * 0.28) / (1 - item.delay * 0.28));
        const e = easeInOutCubic(local01);
        dummy.position.lerpVectors(item.chaos, item.target, e);
        dummy.quaternion.slerpQuaternions(item.chaosQuat, item.targetQuat, e);
        const swing = e > 0.98 ? 1 + Math.sin(time * 1.1 + item.phase) * 0.02 : 1;
        dummy.scale.setScalar(item.scale * (0.5 + 0.5 * e) * swing);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
    });
  };

  useLayoutEffect(() => {
    byType.forEach((items, type) => {
      const inst = refs.current[type];
      if (!inst) return;
      items.forEach((item, i) => inst.setColorAt(i, item.color));
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    });
    write(0, 0);
  }, []);

  useFrame((state, delta) => {
    progress.current = THREE.MathUtils.damp(progress.current, assembled ? 1 : 0, 2.5, delta);
    write(progress.current, state.clock.elapsedTime);
  });

  return (
    <group>
      {byType.map((items, type) => (
        <instancedMesh
          key={type}
          ref={(node) => {
            refs.current[type] = node;
          }}
          args={[geometries[type], materials[type], items.length]}
          frustumCulled={false}
        />
      ))}
    </group>
  );
}
