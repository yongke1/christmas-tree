import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Float } from '@react-three/drei';
import * as THREE from 'three';
import { CONFIG } from '../config';

function makeGlowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255, 240, 205, 0.95)');
  g.addColorStop(0.16, 'rgba(255, 210, 130, 0.4)');
  g.addColorStop(0.45, 'rgba(255, 175, 75, 0.09)');
  g.addColorStop(1, 'rgba(255, 150, 40, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default function TopStar({ assembled }: { assembled: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  const glowRef = useRef<THREE.Sprite>(null);

  const geometry = useMemo(() => {
    const shape = new THREE.Shape();
    const outer = 1.35;
    const inner = 0.62;
    const points = 5;
    for (let i = 0; i < points * 2; i++) {
      const radius = i % 2 === 0 ? outer : inner;
      const angle = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.09,
      bevelSegments: 3,
      curveSegments: 2,
    });
  }, []);

  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: CONFIG.colors.gold,
        emissive: new THREE.Color('#ffab33'),
        emissiveIntensity: 0.6,
        roughness: 0.24,
        metalness: 1,
        envMapIntensity: 1.8,
      }),
    [],
  );

  const glow = useMemo(makeGlowTexture, []);

  const tmpQuat = useMemo(() => new THREE.Quaternion(), []);
  const tmpEuler = useMemo(() => new THREE.Euler(0, 0, 0, 'YXZ'), []);

  useFrame(({ camera }, delta) => {
    const group = groupRef.current;
    if (!group) return;
    // a flat star turns into a sliver when it spins, so keep its face to the lens
    const parent = group.parent;
    const parentYaw = parent ? tmpEuler.setFromQuaternion(parent.getWorldQuaternion(tmpQuat), 'YXZ').y : 0;
    const want = Math.atan2(camera.position.x, camera.position.z) - parentYaw;
    let diff = want - group.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    group.rotation.y += diff * (1 - Math.exp(-4 * delta));
    group.rotation.x = 0.045 * Math.sin(performance.now() * 0.0006);
    const target = assembled ? 1 : 0;
    group.scale.x = THREE.MathUtils.damp(group.scale.x, target, 3, delta);
    group.scale.y = group.scale.x;
    group.scale.z = group.scale.x;
    if (glowRef.current) {
      glowRef.current.material.opacity = THREE.MathUtils.damp(
        glowRef.current.material.opacity,
        target * 0.85,
        3,
        delta,
      );
    }
  });

  return (
    <group position={[0, 11.85, 0]}>
      <Float speed={1.6} rotationIntensity={0.15} floatIntensity={0.35}>
        <group ref={groupRef}>
          <mesh geometry={geometry} material={material} />
          <sprite ref={glowRef} scale={[6.4, 6.4, 1]}>
            <spriteMaterial
              map={glow}
              transparent
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              opacity={0}
              toneMapped={false}
            />
          </sprite>
          <pointLight color={CONFIG.colors.gold} intensity={90} distance={26} decay={2} />
        </group>
      </Float>
    </group>
  );
}
