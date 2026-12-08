import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;

  attribute float aSize;
  attribute float aPhase;
  attribute float aTwinkle;
  attribute vec3 aColor;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float tw = mix(1.0, 0.55 + 0.45 * sin(uTime * (0.7 + aTwinkle * 2.2) + aPhase), aTwinkle);
    gl_PointSize = aSize * uPixelRatio * (0.85 + 0.4 * tw);

    vColor = aColor;
    vAlpha = 0.55 + 0.45 * tw;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    if (d > 0.5) discard;

    float halo = smoothstep(0.5, 0.0, d);
    float core = pow(halo, 3.0);
    gl_FragColor = vec4(vColor * (halo * 0.45 + core * 1.35) * vAlpha, 1.0);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const PALETTE = [
  { color: '#ffffff', weight: 0.46 },
  { color: '#dfe9ff', weight: 0.24 },
  { color: '#aac6ff', weight: 0.14 },
  { color: '#ffeccd', weight: 0.11 },
  { color: '#ffd7b0', weight: 0.05 },
];

function pickColor(rng: () => number) {
  let roll = rng();
  for (const entry of PALETTE) {
    if (roll < entry.weight) return new THREE.Color(entry.color);
    roll -= entry.weight;
  }
  return new THREE.Color('#ffffff');
}

/** A proper starry night: ~19k stars plus a milky-way band. */
export default function Starfield({ count = 19000 }: { count?: number }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  const geometry = useMemo(() => {
    let seed = 778899;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const bandCount = Math.floor(count * 0.32);
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const twinkles = new Float32Array(count);
    const colors = new Float32Array(count * 3);

    const bandNormal = new THREE.Vector3(0.35, 0.9, 0.25).normalize();
    const bandU = new THREE.Vector3(1, 0, 0);
    if (Math.abs(bandNormal.dot(bandU)) > 0.9) bandU.set(0, 1, 0);
    bandU.crossVectors(bandNormal, bandU).normalize();
    const bandV = new THREE.Vector3().crossVectors(bandNormal, bandU).normalize();

    for (let i = 0; i < count; i++) {
      let dir: THREE.Vector3;
      const inBand = i < bandCount;

      if (inBand) {
        // concentrate along a great circle, like the milky way
        const a = rng() * Math.PI * 2;
        dir = new THREE.Vector3()
          .addScaledVector(bandU, Math.cos(a))
          .addScaledVector(bandV, Math.sin(a))
          .addScaledVector(bandNormal, (rng() - 0.5) * 0.16);
        dir.normalize();
      } else {
        // uniform on the sphere
        const u = rng() * 2 - 1;
        const phi = rng() * Math.PI * 2;
        const s = Math.sqrt(1 - u * u);
        dir = new THREE.Vector3(Math.cos(phi) * s, u, Math.sin(phi) * s);
      }

      const radius = 150 + rng() * 30;
      positions[i * 3] = dir.x * radius;
      positions[i * 3 + 1] = dir.y * radius;
      positions[i * 3 + 2] = dir.z * radius;

      const bright = rng();
      sizes[i] = inBand
        ? 0.8 + rng() * 1.1
        : bright > 0.985
          ? 2.6 + rng() * 1.8
          : 0.7 + Math.pow(rng(), 2.2) * 1.7;
      phases[i] = rng() * Math.PI * 2;
      twinkles[i] = rng() < 0.55 ? 0 : 0.25 + rng() * 0.75;

      const tint = pickColor(rng);
      const value = 0.55 + rng() * 0.6 + (bright > 0.985 ? 0.5 : 0);
      colors[i * 3] = tint.r * value;
      colors[i * 3 + 1] = tint.g * value;
      colors[i * 3 + 2] = tint.b * value;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aTwinkle', new THREE.BufferAttribute(twinkles, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 220);

    return geo;
  }, [count]);

  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
  });

  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={-10} />;
}
