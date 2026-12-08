import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

type Glow = {
  position: [number, number, number];
  scale: number;
  color: string;
  opacity: number;
  speed: number;
};

const GLOWS: Glow[] = [
  { position: [-26, 7, -30], scale: 26, color: '#1fb6d8', opacity: 0.06, speed: 0.09 },
  { position: [28, 10, -34], scale: 28, color: '#b744a8', opacity: 0.075, speed: 0.07 },
  { position: [-18, -6, -20], scale: 22, color: '#7b4bd8', opacity: 0.055, speed: 0.11 },
  { position: [22, -8, -24], scale: 26, color: '#2f7fd8', opacity: 0.06, speed: 0.08 },
  { position: [4, 18, -48], scale: 32, color: '#4a2f8f', opacity: 0.075, speed: 0.05 },
  { position: [-36, 2, 8], scale: 24, color: '#d95f8a', opacity: 0.04, speed: 0.06 },
  { position: [34, -2, 10], scale: 26, color: '#31c9c4', opacity: 0.04, speed: 0.1 },
  { position: [0, -14, -14], scale: 26, color: '#2f6fd8', opacity: 0.055, speed: 0.06 },
];

function makeGlowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.35)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.08)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Big, out-of-focus colour blobs that give the scene depth of field. */
export default function NeonBokeh() {
  const group = useRef<THREE.Group>(null);
  const sprites = useRef<(THREE.Sprite | null)[]>([]);
  const texture = useMemo(makeGlowTexture, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    sprites.current.forEach((sprite, i) => {
      if (!sprite) return;
      const g = GLOWS[i];
      const driftX = Math.sin(t * g.speed + i * 1.7) * 1.6;
      const driftY = Math.cos(t * g.speed * 0.8 + i) * 1.2;
      sprite.position.set(g.position[0] + driftX, g.position[1] + driftY, g.position[2]);
      const material = sprite.material as THREE.SpriteMaterial;
      material.opacity = g.opacity * (0.75 + 0.25 * Math.sin(t * 0.4 + i));
    });
  });

  return (
    <group ref={group}>
      {GLOWS.map((g, i) => (
        <sprite
          key={i}
          ref={(node) => {
            sprites.current[i] = node;
          }}
          position={g.position}
          scale={[g.scale, g.scale, 1]}
        >
          <spriteMaterial
            map={texture}
            color={g.color}
            transparent
            opacity={g.opacity}
            depthWrite={false}
            depthTest={true}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
          />
        </sprite>
      ))}
    </group>
  );
}
