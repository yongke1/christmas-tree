import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * A low pool of warm mist instead of a hard ground plane: the tree sinks into
 * the dark and nothing reads as a platform edge.
 */
export default function GroundMist({ assembled }: { assembled: boolean }) {
  const material = useRef<THREE.MeshBasicMaterial>(null);
  useFrame((_, delta) => {
    if (!material.current) return;
    material.current.opacity = THREE.MathUtils.damp(
      material.current.opacity,
      assembled ? 1 : 0.25,
      2,
      delta,
    );
  });
  const texture = useMemo(() => {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(206, 198, 172, 0.22)');
    g.addColorStop(0.22, 'rgba(150, 165, 130, 0.12)');
    g.addColorStop(0.5, 'rgba(80, 120, 95, 0.06)');
    g.addColorStop(0.78, 'rgba(30, 50, 42, 0.015)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -13.1, 0]}>
      <planeGeometry args={[96, 96]} />
      <meshBasicMaterial
        ref={material}
        map={texture}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </mesh>
  );
}
