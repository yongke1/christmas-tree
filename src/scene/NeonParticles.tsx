import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const NEON = [
  new THREE.Color('#7ff3ff'), // cyan
  new THREE.Color('#ff7ada'), // magenta
  new THREE.Color('#a98cff'), // violet
  new THREE.Color('#ffd2a0'), // warm
  new THREE.Color('#6dffc4'), // mint
];

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;

  attribute vec3 aColor;
  attribute float aPhase;
  attribute float aRadius;
  attribute float aHeight;
  attribute float aSpeed;
  attribute float aSize;
  attribute float aAlpha;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float angle = aPhase + uTime * aSpeed;
    float breathe = 1.0 + sin(uTime * 0.22 + aPhase) * 0.06;
    float r = aRadius * breathe;

    vec3 p = vec3(
      cos(angle) * r,
      aHeight + sin(uTime * 0.45 + aPhase * 1.7) * 1.2,
      sin(angle) * r
    );

    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float twinkle = 0.55 + 0.45 * sin(uTime * 1.4 + aPhase * 3.1);
    gl_PointSize = aSize * uPixelRatio * (330.0 / max(1.0, -mvPosition.z));

    vColor = aColor;
    vAlpha = aAlpha * twinkle;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    if (d > 0.5) discard;

    float halo = pow(smoothstep(0.5, 0.0, d), 1.6);
    float core = pow(smoothstep(0.22, 0.0, d), 2.0);

    vec3 col = vColor * (0.55 * halo + 1.9 * core);
    gl_FragColor = vec4(col * vAlpha, 1.0);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Drifting neon motes orbiting the tree — the "fireflies" of the scene. */
export default function NeonParticles({ count = 360 }: { count?: number }) {
  const points = useRef<THREE.Points>(null);

  const { geometry, material } = useMemo(() => {
    let seed = 20251224;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const radii = new Float32Array(count);
    const heights = new Float32Array(count);
    const speeds = new Float32Array(count);
    const sizes = new Float32Array(count);
    const alphas = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const bokeh = rng() < 0.05;
      const near = rng() < 0.72;
      // big soft bokeh stays outside the tree so it never covers the ornaments
      const radius = bokeh ? 27 + rng() * 12 : near ? 12 + rng() * 11 : 23 + rng() * 9;
      const height = -15 + rng() * 34;
      const tint = NEON[Math.floor(rng() * NEON.length)].clone();
      const brightness = 0.95 + rng() * 1.35;
      tint.multiplyScalar(brightness);

      phases[i] = rng() * Math.PI * 2;
      radii[i] = radius;
      heights[i] = height;
      speeds[i] = (0.02 + rng() * 0.075) * (rng() < 0.5 ? -1 : 1);
      sizes[i] = bokeh ? 1.9 + rng() * 1.2 : 0.55 + rng() * 1.1;
      alphas[i] = bokeh ? 0.12 + rng() * 0.08 : 0.38 + rng() * 0.34;

      positions[i * 3] = 0;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = 0;

      colors[i * 3] = tint.r;
      colors[i * 3 + 1] = tint.g;
      colors[i * 3 + 2] = tint.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
    geo.setAttribute('aHeight', new THREE.BufferAttribute(heights, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 120);

    const mat = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return { geometry: geo, material: mat };
  }, [count]);

  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
  });

  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} renderOrder={2} />;
}
