import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CONFIG, sampleCone } from '../config';

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform float uScatter;
  uniform float uPixelRatio;
  uniform float uSize;

  attribute vec3 aTargetPos;
  attribute float aRandom;
  attribute float aT;
  attribute float aDepth;

  varying float vT;
  varying float vRandom;
  varying float vAlpha;
  varying float vDepth;

  float easeInOutCubic(float t) {
    return t < 0.5 ? 4.0 * t * t * t : 0.5 * pow(2.0 * t - 2.0, 3.0) + 1.0;
  }

  void main() {
    // per-needle stagger so the tree grows instead of snapping
    float delay = aRandom * 0.34;
    float p = clamp((uProgress - delay) / (1.0 - delay + 0.0001), 0.0, 1.0);
    float t = easeInOutCubic(p);

    // slow drift while scattered
    vec3 drift = vec3(
      sin(uTime * 0.55 + aRandom * 12.0),
      cos(uTime * 0.45 + aRandom * 9.0),
      sin(uTime * 0.40 + aRandom * 15.0)
    ) * 0.55;

    // needles breathe once the tree is formed
    vec3 idle = vec3(
      sin(uTime * 0.8 + position.y * 0.6),
      sin(uTime * 0.6 + position.x * 0.5) * 0.5,
      cos(uTime * 0.7 + position.z * 0.6)
    ) * 0.10;

    vec3 finalPos = mix(position + drift, aTargetPos + idle, t);

    // a held print pulls the needles off the tree: outward, then orbiting
    if (uScatter > 0.001) {
      float r = length(finalPos.xz);
      vec2 dir = r > 0.0001 ? finalPos.xz / r : vec2(1.0, 0.0);
      finalPos.xz += dir * uScatter * (2.2 + aRandom * 7.6);
      finalPos.y += sin(aRandom * 31.0 + uTime * 0.8) * uScatter * 1.7;
      float ang = uTime * (0.35 + aRandom * 0.85) * uScatter;
      float ca = cos(ang);
      float sa = sin(ang);
      finalPos.xz = mat2(ca, -sa, sa, ca) * finalPos.xz;
    }

    // a hint of swirl during the flight
    float swirl = sin(t * 3.14159265) * 0.9;
    finalPos.x += sin(aRandom * 40.0 + uTime * 0.8) * swirl;
    finalPos.z += cos(aRandom * 40.0 + uTime * 0.8) * swirl;

    vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = uSize * uPixelRatio * (0.55 + aRandom * 0.9) * (1.0 + uScatter * 0.4) * (300.0 / max(1.0, -mvPosition.z));
    gl_PointSize = min(gl_PointSize, 24.0);

    vT = aT;
    vRandom = aRandom;
    vAlpha = mix(0.55, 1.0, t);
    vDepth = aDepth;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uDeep;
  uniform vec3 uMid;
  uniform vec3 uBright;
  uniform vec3 uGold;

  varying float vT;
  varying float vRandom;
  varying float vAlpha;
  varying float vDepth;

  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.0, d);
    a *= a;

    vec3 col = mix(uDeep, uMid, smoothstep(0.04, 0.92, vT));
    col = mix(col, uBright, step(0.975, vRandom) * 0.55);
    col = mix(col, uGold, step(0.992, vRandom) * 0.85);
    col *= 0.72 + vRandom * 0.6;
    col *= 1.0 - vDepth * 0.72;

    gl_FragColor = vec4(col * a * vAlpha, 1.0);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export default function Foliage({ assembled, scatter }: { assembled: boolean; scatter: number }) {
  const pointsRef = useRef<THREE.Points>(null);

  const { geometry, material } = useMemo(() => {
    const count = CONFIG.counts.foliage;
    const positions = new Float32Array(count * 3);
    const targets = new Float32Array(count * 3);
    const randoms = new Float32Array(count);
    const heights = new Float32Array(count);
    const depths = new Float32Array(count);

    const rng = (() => {
      let s = 777;
      return () => {
        s = (s * 1664525 + 1013904223) % 4294967296;
        return s / 4294967296;
      };
    })();

    for (let i = 0; i < count; i++) {
      // scattered state: a wide, slightly flattened cloud
      const phi = rng() * Math.PI * 2;
      const cost = rng() * 2 - 1;
      const sinT = Math.sqrt(1 - cost * cost);
      const radius = 9 + Math.pow(rng(), 0.6) * 14;
      positions[i * 3] = Math.cos(phi) * sinT * radius;
      positions[i * 3 + 1] = cost * radius * 0.7;
      positions[i * 3 + 2] = Math.sin(phi) * sinT * radius;

      const p = sampleCone(rng, 0.3);
      targets[i * 3] = p.x;
      targets[i * 3 + 1] = p.y;
      targets[i * 3 + 2] = p.z;

      randoms[i] = rng();
      heights[i] = p.t;
      depths[i] = p.depth;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aTargetPos', new THREE.BufferAttribute(targets, 3));
    geo.setAttribute('aRandom', new THREE.BufferAttribute(randoms, 1));
    geo.setAttribute('aT', new THREE.BufferAttribute(heights, 1));
    geo.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60);

    const mat = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uScatter: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
        uSize: { value: 0.76 },
        uDeep: { value: new THREE.Color(CONFIG.colors.deep) },
        uMid: { value: new THREE.Color(CONFIG.colors.mid) },
        uBright: { value: new THREE.Color(CONFIG.colors.bright) },
        uGold: { value: new THREE.Color(CONFIG.colors.gold) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return { geometry: geo, material: mat };
  }, []);

  useFrame((state, delta) => {
    const mat = pointsRef.current?.material as THREE.ShaderMaterial | undefined;
    if (!mat) return;
    mat.uniforms.uTime.value = state.clock.elapsedTime;
    mat.uniforms.uProgress.value = THREE.MathUtils.damp(
      mat.uniforms.uProgress.value,
      assembled ? 1 : 0,
      2.4,
      delta,
    );
    mat.uniforms.uScatter.value = THREE.MathUtils.damp(
      mat.uniforms.uScatter.value,
      scatter,
      3.0,
      delta,
    );
  });

  return <points ref={pointsRef} geometry={geometry} material={material} frustumCulled={false} />;
}
