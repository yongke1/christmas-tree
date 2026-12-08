import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { branchRadius, coneY } from '../config';

type Item = {
  chaos: THREE.Vector3;
  target: THREE.Vector3;
  chaosQuat: THREE.Quaternion;
  targetQuat: THREE.Quaternion;
  scale: number;
  delay: number;
  phase: number;
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 0.5 * Math.pow(2 * t - 2, 3) + 1);

function starGeometry() {
  const shape = new THREE.Shape();
  const outer = 0.5;
  const inner = 0.21;
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 1,
  });
}

const TYPES = 4; // 0 gold bauble · 1 glowing lantern · 2 gold star · 3 red bauble

/** Gold on the tree: polished baubles, warm glowing lanterns, little stars. */
export default function GoldenOrnaments({ assembled }: { assembled: boolean }) {
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const progress = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const byType = useMemo<Item[][]>(() => {
    let seed = 88112;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const buckets: Item[][] = [[], [], [], []];
    const counts = [38, 20, 26, 34];

    for (let type = 0; type < TYPES; type++) {
      for (let i = 0; i < counts[type]; i++) {
        // area-correct placement over the cone
        const t = 0.06 + (1 - Math.sqrt(1 - rng())) * 0.84;
        const theta = rng() * Math.PI * 2;
        const r = branchRadius(t, theta) + 0.22;
        const target = new THREE.Vector3(
          Math.cos(theta) * r,
          coneY(t) - (type === 1 ? 0.18 : 0.05),
          Math.sin(theta) * r,
        );
        const chaos = new THREE.Vector3(
          (rng() - 0.5) * 34,
          (rng() - 0.5) * 26,
          (rng() - 0.5) * 34,
        );

        const scale =
          type === 0 ? 0.26 + rng() * 0.16 : type === 1 ? 0.1 + rng() * 0.06 : type === 2 ? 0.34 + rng() * 0.16 : 0.28 + rng() * 0.17;

        const targetQuat = new THREE.Quaternion().setFromEuler(
          type === 2
            ? new THREE.Euler((rng() - 0.5) * 1.2, rng() * Math.PI * 2, (rng() - 0.5) * 1.2)
            : new THREE.Euler(0, rng() * Math.PI * 2, 0),
        );

        buckets[type].push({
          chaos,
          target,
          chaosQuat: new THREE.Quaternion().setFromEuler(
            new THREE.Euler(rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2),
          ),
          targetQuat,
          scale,
          delay: rng(),
          phase: rng() * Math.PI * 2,
        });
      }
    }
    return buckets;
  }, []);

  const geometries = useMemo(
    () => [
      new THREE.SphereGeometry(1, 18, 14),
      new THREE.SphereGeometry(1, 18, 14),
      starGeometry(),
      new THREE.SphereGeometry(1, 18, 14),
    ],
    [],
  );

  const materials = useMemo(
    () => [
      new THREE.MeshStandardMaterial({
        color: '#f2bd62',
        metalness: 1,
        roughness: 0.15,
        emissive: '#6b3f00',
        emissiveIntensity: 0.35,
        envMapIntensity: 2.2,
      }),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffb347').multiplyScalar(1.45),
        toneMapped: false,
      }),
      new THREE.MeshStandardMaterial({
        color: '#f5c96f',
        metalness: 1,
        roughness: 0.18,
        emissive: '#5c3a05',
        emissiveIntensity: 0.4,
        envMapIntensity: 2.2,
      }),
      new THREE.MeshStandardMaterial({
        color: '#c0122c',
        metalness: 0.72,
        roughness: 0.16,
        emissive: '#42040f',
        emissiveIntensity: 0.35,
        envMapIntensity: 2.4,
      }),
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
        // baubles sway a touch, lanterns breathe
        const pulse = type === 1 ? 1 + Math.sin(time * 1.6 + item.phase) * 0.05 : 1;
        dummy.scale.setScalar(item.scale * (0.15 + 0.85 * e) * pulse);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
    });
  };

  useLayoutEffect(() => {
    write(0, 0);
  }, []);

  useFrame((state, delta) => {
    progress.current = THREE.MathUtils.damp(progress.current, assembled ? 1 : 0, 2.6, delta);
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
