import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { CONFIG, PHOTO_PATHS, buildPhotoOrnaments } from '../config';
import { makePolaroidTexture } from './polaroidTexture';

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 0.5 * Math.pow(2 * t - 2, 3) + 1);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const Y_AXIS = new THREE.Vector3(0, 1, 0);

export default function Polaroids({ assembled, lifted }: { assembled: boolean; lifted: boolean }) {
  const textures = useLoader(THREE.TextureLoader, PHOTO_PATHS);
  const ornaments = useMemo(() => buildPhotoOrnaments(), []);

  const polaroidTextures = useMemo(
    () =>
      textures.map((tex, i) =>
        makePolaroidTexture(
          tex.image as HTMLImageElement,
          CONFIG.colors.borders[i % CONFIG.colors.borders.length],
        ),
      ),
    [textures],
  );

  const geometry = useMemo(() => new THREE.PlaneGeometry(1.25, 1.5), []);
  const materials = useMemo(
    () =>
      polaroidTextures.map(
        (map) =>
          new THREE.MeshBasicMaterial({
            map,
            color: new THREE.Color().setScalar(1.0),
            side: THREE.DoubleSide,
            toneMapped: false,
            alphaTest: 0.5,
          }),
      ),
    [polaroidTextures],
  );

  // one InstancedMesh per photo -> a few dozen draw calls for hundreds of cards
  const groups = useMemo(() => {
    const byTexture = new Map<number, number[]>();
    ornaments.forEach((o, i) => {
      const list = byTexture.get(o.textureIndex) ?? [];
      list.push(i);
      byTexture.set(o.textureIndex, list);
    });
    return [...byTexture.entries()].map(([textureIndex, indices]) => ({ textureIndex, indices }));
  }, [ornaments]);

  const meshes = useRef<(THREE.InstancedMesh | null)[]>([]);
  const progress = useRef(0);
  const lift = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tumble = useMemo(() => new THREE.Quaternion(), []);
  const shimmer = useMemo(() => new THREE.Color(), []);

  const write = (p: number, time: number, liftValue: number) => {
    groups.forEach((group, gi) => {
      const mesh = meshes.current[gi];
      if (!mesh) return;
      group.indices.forEach((itemIndex, local) => {
        const o = ornaments[itemIndex];
        const delay = o.delay * 0.3;
        const local01 = clamp01((p - delay) / (1 - delay));
        const e = easeInOutCubic(local01);

        dummy.position.lerpVectors(o.chaos, o.target, e);
        if (e > 0.98) {
          dummy.position.x += Math.sin(time * o.bob.speed + o.bob.phase) * o.bob.amp;
          dummy.position.y += Math.cos(time * o.bob.speed * 0.8 + o.bob.phase) * o.bob.amp * 0.9;
        }
        // every memory gently breathes and twinkles while it hangs there
        const twinkle = 0.86 + 0.2 * Math.sin(time * 1.75 + o.bob.phase * 2.3);
        const pulse = 1 + 0.1 * Math.sin(time * 1.2 + o.bob.phase);

        dummy.quaternion.slerpQuaternions(o.chaosQuat, o.targetQuat, e);
        if (e < 0.995) {
          tumble.setFromAxisAngle(Y_AXIS, time * 0.45 * (1 - e) + o.bob.phase);
          dummy.quaternion.multiply(tumble);
        }
        dummy.scale.setScalar(o.scale * (0.55 + 0.45 * e) * (1 + 0.22 * liftValue) * pulse);
        dummy.updateMatrix();
        mesh.setMatrixAt(local, dummy.matrix);

        shimmer.setScalar(e < 0.02 ? 1 : twinkle);
        mesh.setColorAt(local, shimmer);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  };

  useLayoutEffect(() => {
    write(0, 0, 0);
  }, []);

  useFrame((state, delta) => {
    progress.current = THREE.MathUtils.damp(progress.current, assembled ? 1 : 0, 2.2, delta);
    lift.current = THREE.MathUtils.damp(lift.current, lifted ? 1 : 0, 3.2, delta);
    materials.forEach((material) => material.color.setScalar(1 + 0.14 * lift.current));
    write(progress.current, state.clock.elapsedTime, lift.current);
  });

  return (
    <group>
      {groups.map((group, gi) => (
        <instancedMesh
          key={group.textureIndex}
          ref={(node) => {
            meshes.current[gi] = node;
          }}
          args={[geometry, materials[group.textureIndex], group.indices.length]}
          frustumCulled={false}
        />
      ))}
    </group>
  );
}
