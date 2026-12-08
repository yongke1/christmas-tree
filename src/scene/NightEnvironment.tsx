import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * A tiny procedural equirect sky (no network HDRIs) used as the scene
 * environment so metal (the gold star, baubles) reflects something.
 */
export default function NightEnvironment() {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);

  useEffect(() => {
    const w = 1024;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#03060d');
    sky.addColorStop(0.42, '#061420');
    sky.addColorStop(0.56, '#0d2a22');
    sky.addColorStop(0.72, '#07120f');
    sky.addColorStop(1, '#020604');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const glow = (cx: number, cy: number, radius: number, color: string) => {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    };
    glow(w * 0.5, h * 0.62, w * 0.36, 'rgba(255, 186, 96, 0.55)');
    glow(w * 0.18, h * 0.5, w * 0.22, 'rgba(96, 170, 255, 0.22)');
    glow(w * 0.84, h * 0.44, w * 0.2, 'rgba(255, 110, 80, 0.16)');

    const texture = new THREE.CanvasTexture(canvas);
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.colorSpace = THREE.SRGBColorSpace;

    const pmrem = new THREE.PMREMGenerator(gl);
    const envMap = pmrem.fromEquirectangular(texture).texture;

    scene.environment = envMap;
    scene.environmentIntensity = 0.85;

    return () => {
      scene.environment = null;
      envMap.dispose();
      pmrem.dispose();
      texture.dispose();
    };
  }, [gl, scene]);

  return null;
}
