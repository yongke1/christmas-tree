import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

type Meteor = {
  start: THREE.Vector3;
  dir: THREE.Vector3;
  period: number;
  phase: number;
  travel: number;
  length: number;
  width: number;
  brightness: number;
  tint: THREE.Color;
};

function makeStreakTexture() {
  const w = 64;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    const v = y / (h - 1); // 0 = tail, 1 = head
    const tail = Math.pow(v, 2.9) * 0.7;
    const headGlow = Math.exp(-Math.pow((1 - v) / 0.035, 2)) * 1.9;
    for (let x = 0; x < w; x++) {
      const dx = (x / (w - 1) - 0.5) * 2;
      const across = Math.exp(-dx * dx * 2.8);
      const acrossHead = Math.exp(-dx * dx * 1.1);
      const a = Math.min(1, tail * across + headGlow * acrossHead);
      const i = (y * w + x) * 4;
      image.data[i] = 255;
      image.data[i + 1] = 255;
      image.data[i + 2] = 255;
      image.data[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(image, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/**
 * A continuous meteor shower: instanced streak quads that are billboarded to
 * the camera and aligned with their flight direction. Everything is computed
 * from a shared clock, so the shower never runs out and costs one draw call.
 */
export default function Meteors({ count = 46 }: { count?: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const texture = useMemo(makeStreakTexture, []);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const meteors = useMemo<Meteor[]>(() => {
    let seed = 90210;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const list: Meteor[] = [];

    for (let i = 0; i < count; i++) {
      // start high on a wide dome, always a little above the horizon
      const theta = rng() * Math.PI * 2;
      const elevation = 0.12 + rng() * 0.8;
      const radius = 95 + rng() * 45;
      const start = new THREE.Vector3(
        Math.cos(theta) * Math.cos(elevation) * radius,
        Math.sin(elevation) * radius,
        Math.sin(theta) * Math.cos(elevation) * radius,
      );

      // parallel-ish shower with a slight spread
      const dir = new THREE.Vector3(
        -0.42 + (rng() - 0.5) * 0.35,
        -1,
        -0.3 + (rng() - 0.5) * 0.35,
      ).normalize();

      const warm = rng() > 0.22;
      list.push({
        start,
        dir,
        period: 4.5 + rng() * 6,
        phase: rng(),
        travel: 90 + rng() * 60,
        length: 16 + rng() * 14,
        width: 0.16 + rng() * 0.12,
        brightness: 1.3 + rng() * 1.2,
        tint: warm ? new THREE.Color('#ffe4b5') : new THREE.Color('#cfe3ff'),
      });
    }
    return list;
  }, [count]);

  const geometry = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    [texture],
  );

  const color = useMemo(() => new THREE.Color(), []);
  const normal = useMemo(() => new THREE.Vector3(), []);
  const dirPerp = useMemo(() => new THREE.Vector3(), []);
  const xAxis = useMemo(() => new THREE.Vector3(), []);
  const yAxis = useMemo(() => new THREE.Vector3(), []);
  const center = useMemo(() => new THREE.Vector3(), []);

  useFrame((state) => {
    const inst = mesh.current;
    if (!inst) return;
    const time = state.clock.elapsedTime;
    const camera = state.camera;

    meteors.forEach((m, i) => {
      const u = (time / m.period + m.phase) % 1;

      center.copy(m.start).addScaledVector(m.dir, u * m.travel);

      // fade in at birth, out before the loop restarts
      const fadeIn = THREE.MathUtils.smoothstep(u, 0, 0.05);
      const fadeOut = 1 - THREE.MathUtils.smoothstep(u, 0.86, 1);
      const alpha = fadeIn * fadeOut;

      normal.copy(camera.position).sub(center).normalize();
      dirPerp.copy(m.dir).addScaledVector(normal, -m.dir.dot(normal));
      if (dirPerp.lengthSq() < 1e-6) return;
      dirPerp.normalize();
      xAxis.crossVectors(dirPerp, normal).normalize().multiplyScalar(m.width);
      yAxis.copy(dirPerp).multiplyScalar(m.length);

      dummy.matrix.makeBasis(xAxis, yAxis, normal);
      dummy.matrix.setPosition(
        center.x - dirPerp.x * m.length * 0.5,
        center.y - dirPerp.y * m.length * 0.5,
        center.z - dirPerp.z * m.length * 0.5,
      );
      inst.setMatrixAt(i, dummy.matrix);

      color.copy(m.tint).multiplyScalar(alpha * m.brightness);
      inst.setColorAt(i, color);
    });

    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, material, meteors.length]}
      frustumCulled={false}
      renderOrder={1}
    />
  );
}
