import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

function makeGlow() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255, 214, 150, 0.85)');
  g.addColorStop(0.35, 'rgba(255, 180, 90, 0.3)');
  g.addColorStop(0.7, 'rgba(255, 150, 60, 0.06)');
  g.addColorStop(1, 'rgba(255, 140, 40, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Warm halo behind the tree, so the gold reads against the cool sky. */
export default function GoldenAura({ assembled }: { assembled: boolean }) {
  const sprite = useRef<THREE.Sprite>(null);
  const texture = useMemo(makeGlow, []);

  useFrame((state, delta) => {
    const material = sprite.current?.material as THREE.SpriteMaterial | undefined;
    if (!material) return;
    const target = (assembled ? 0.085 : 0.02) * (0.9 + 0.1 * Math.sin(state.clock.elapsedTime * 0.8));
    material.opacity = THREE.MathUtils.damp(material.opacity, target, 2, delta);
  });

  return (
    <sprite ref={sprite} position={[0, -1, -16]} scale={[42, 42, 1]}>
      <spriteMaterial
        map={texture}
        color="#ffc98f"
        transparent
        opacity={0}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </sprite>
  );
}
