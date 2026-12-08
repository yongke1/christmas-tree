import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

const vertexShader = /* glsl */ `
  varying vec3 vPos;
  void main() {
    vPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uTeal;
  uniform vec3 uMagenta;
  uniform vec3 uViolet;
  varying vec3 vPos;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z);
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.55;
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p *= 2.03;
      a *= 0.5;
    }
    return v;
  }

  float aurora(vec3 d, float baseY, float phase) {
    float wave = sin(d.x * 2.6 + phase) * 0.09 + sin(d.x * 5.1 - phase * 1.3) * 0.035;
    return smoothstep(0.12, 0.0, abs(d.y - baseY - wave));
  }

  void main() {
    vec3 d = normalize(vPos);

    float clouds = fbm(d * 2.1);
    float veil = fbm(d * 4.6 + vec3(3.1, 0.0, 1.7));
    float band = smoothstep(0.62, 0.0, abs(d.y - 0.02));

    vec3 col = uDeep;
    col = mix(col, uTeal, smoothstep(0.42, 0.9, clouds) * 0.85);
    col = mix(col, uMagenta, smoothstep(0.55, 0.97, veil) * (0.18 + band * 0.42));
    col = mix(col, uViolet, smoothstep(0.6, 1.0, clouds * veil) * 0.5);

    float a1 = aurora(d, 0.24, uTime * 0.12);
    float a2 = aurora(d, 0.40, uTime * 0.09 + 2.1);
    col += uTeal * a1 * 0.42 * (0.4 + 0.6 * clouds);
    col += uViolet * a2 * 0.38 * (0.4 + 0.6 * veil);
    col += uMagenta * a1 * a2 * 0.5;

    col += uTeal * 0.3 * smoothstep(0.15, -0.55, d.y);
    col += uMagenta * 0.16 * smoothstep(0.25, -0.2, d.y) * band;

    col *= (0.55 + 0.9 * clouds) * 1.15;
    gl_FragColor = vec4(col, 1.0);
  }
`;

/**
 * Painterly nebula sky. The expensive fbm shader is baked once into a cube map,
 * so the per-frame cost is a single skybox lookup instead of millions of noise
 * samples — this keeps 60fps at retina resolution.
 */
export default function Nebula() {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color('#04050f') },
      uTeal: { value: new THREE.Color('#0d4a4a') },
      uMagenta: { value: new THREE.Color('#4a1247') },
      uViolet: { value: new THREE.Color('#221059') },
    }),
    [],
  );

  useEffect(() => {
    const previousBackground = scene.background;
    const previousRotation = scene.backgroundRotation.clone();

    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
    });
    const geometry = new THREE.SphereGeometry(40, 48, 24);
    const sky = new THREE.Mesh(geometry, material);
    const tempScene = new THREE.Scene();
    tempScene.add(sky);

    const target = new THREE.WebGLCubeRenderTarget(1024, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    const cubeCamera = new THREE.CubeCamera(0.1, 200, target);
    cubeCamera.update(gl, tempScene);

    scene.background = target.texture;
    scene.backgroundIntensity = 1.1;
    scene.backgroundRotation.set(0, 0, 0);

    geometry.dispose();
    material.dispose();

    return () => {
      scene.background = previousBackground;
      scene.backgroundRotation.copy(previousRotation);
      target.dispose();
    };
  }, [gl, scene, uniforms]);

  useFrame((_, delta) => {
    scene.backgroundRotation.y += delta * 0.006;
  });

  return null;
}
