import { Suspense, useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { PerspectiveCamera as PerspectiveCameraType } from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Sparkles } from '@react-three/drei';
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';

import Foliage from './Foliage';
import Polaroids from './Polaroids';
import FairyLights from './FairyLights';
import Gifts from './Gifts';
import TopStar from './TopStar';
import Snowfall from './Snowfall';
import GroundMist from './GroundMist';
import NightEnvironment from './NightEnvironment';
import Nebula from './Nebula';
import NeonParticles from './NeonParticles';
import NeonBokeh from './NeonBokeh';
import GoldenOrnaments from './GoldenOrnaments';
import GoldGarlands from './GoldGarlands';
import GoldenAura from './GoldenAura';
import Meteors from './Meteors';
import CinematicDirector from './CinematicDirector';
import Starfield from './Starfield';

type Props = {
  assembled: boolean;
  handRotation: React.MutableRefObject<number>;
  lifted: boolean;
  /** a print is being held up: the lens leans in a little */
  focused: boolean;
  showcase: boolean;
};

function ResponsiveCamera({ paused, focused }: { paused: boolean; focused: boolean }) {
  const camera = useThree((state) => state.camera) as PerspectiveCameraType;
  const base = useRef(38);

  useEffect(() => {
    const update = () => {
      base.current = window.innerHeight > window.innerWidth * 1.1 ? 50 : 38;
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useFrame((_, delta) => {
    if (paused) return; // the cinematic director owns the lens meanwhile
    const target = base.current * (focused ? 0.87 : 1);
    camera.fov = THREE.MathUtils.damp(camera.fov, target, 3.2, delta);
    camera.updateProjectionMatrix();
  });

  return null;
}

export default function TreeScene({ assembled, handRotation, lifted, focused, showcase }: Props) {
  const controls = useRef<OrbitControlsImpl>(null);

  useFrame(() => {
    const c = controls.current;
    const speed = handRotation.current;
    if (!c || Math.abs(speed) < 0.0005) return;
    c.setAzimuthalAngle(c.getAzimuthalAngle() + speed);
  });

  return (
    <>
      <color attach="background" args={['#04050f']} />

      <PerspectiveCamera makeDefault position={[0, 1.2, 44]} fov={38} near={0.5} far={260} />
      <OrbitControls
        ref={controls}
        target={[0, -1.2, 0]}
        enablePan={false}
        enableDamping
        dampingFactor={0.06}
        rotateSpeed={0.55}
        zoomSpeed={0.7}
        enabled={!showcase}
        minDistance={12}
        maxDistance={95}
        maxPolarAngle={3.0}
        minPolarAngle={0.12}
        autoRotate={false}
      />

      <ResponsiveCamera paused={showcase} focused={focused} />
      <Nebula />
      <CinematicDirector active={showcase} controls={controls} />
      <NightEnvironment />

      <ambientLight intensity={0.5} color="#2c5142" />
      <pointLight position={[18, 16, 20]} intensity={1100} distance={90} decay={2} color="#ffd9a4" />
      <pointLight position={[-20, 6, -16]} intensity={620} distance={80} decay={2} color="#7fc6ff" />
      <pointLight position={[0, -10, 16]} intensity={420} distance={70} decay={2} color="#ffb066" />
      <pointLight position={[0, 2, 0]} intensity={450} distance={22} decay={2} color="#ffbe5c" />
      <pointLight position={[-24, 6, -12]} intensity={620} distance={70} decay={2} color="#ff5ec8" />
      <pointLight position={[24, 10, -10]} intensity={620} distance={70} decay={2} color="#5ce1ff" />

      <Starfield count={19000} />
      <Meteors count={60} />

      <group position={[0, -2, 0]}>
        <Foliage assembled={assembled} scatter={focused ? 1 : 0} />
        <Suspense fallback={null}>
          <Polaroids assembled={assembled} lifted={lifted} />
        </Suspense>
        <Gifts assembled={assembled} />
        <GoldGarlands assembled={assembled} />
        <FairyLights assembled={assembled} />
        <GoldenOrnaments assembled={assembled} />
        <TopStar assembled={assembled} />
      </group>

      <GoldenAura assembled={assembled} />
      <NeonBokeh />
      <GroundMist assembled={assembled} />
      <Snowfall />
      <NeonParticles count={240} />
      <Sparkles
        count={300}
        scale={[26, 22, 26]}
        position={[0, -1, 0]}
        size={2.6}
        speed={0.2}
        opacity={0.55}
        color="#ffd27a"
        noise={0.3}
      />
      <Sparkles
        count={220}
        scale={[36, 4, 36]}
        position={[0, -11.6, 0]}
        size={1.8}
        speed={0.12}
        opacity={0.32}
        color="#cfe4ff"
        noise={0.2}
      />
      <Sparkles
        count={240}
        scale={[38, 34, 38]}
        position={[0, 2, 0]}
        size={2.2}
        speed={0.25}
        opacity={0.5}
        color="#ffe2b0"
        noise={0.4}
      />

      <EffectComposer multisampling={0}>
        <Bloom
          luminanceThreshold={1.05}
          luminanceSmoothing={0.2}
          intensity={0.72}
          radius={0.7}
          mipmapBlur
        />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette eskil={false} offset={0.22} darkness={0.72} />
      </EffectComposer>
    </>
  );
}
