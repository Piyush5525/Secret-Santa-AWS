import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GiftBox } from '../../three/components/GiftBox';
import type { ProgressRef } from '../../three/types';

type Mood = 'idle' | 'sending' | 'sent' | 'error' | 'success';

/** Turns slowly while you type, spins quickly when the code is sent and opens its lid when you're in. */
function Spinner({ mood }: { mood: Mood }) {
  const g = useRef<THREE.Group>(null);
  const open: ProgressRef = useRef(0);
  const speed = useRef(0.5);
  useFrame((state, dt) => {
    if (!g.current) return;
    const want = mood === 'sending' ? 3.2 : mood === 'success' ? 0.15 : 0.5;
    speed.current += (want - speed.current) * Math.min(1, dt * 3);
    g.current.rotation.y += speed.current * dt;
    g.current.position.y = Math.sin(state.clock.elapsedTime * 1.6) * 0.04;
    // A wrong code makes the box wobble on its corner.
    g.current.rotation.z = mood === 'error' ? Math.sin(state.clock.elapsedTime * 26) * 0.08 : g.current.rotation.z * 0.85;
    open.current = mood === 'success' ? 1 : 0;
  });
  return (
    <group ref={g} rotation={[0.18, 0.6, 0]}>
      <GiftBox openRef={open} scale={0.62} innerGlow={false} />
    </group>
  );
}

export default function Gift3D({ mood }: { mood: Mood }) {
  return (
    <Canvas
      className="gift3d"
      dpr={[1, 1.75]}
      gl={{ alpha: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.1 }}
      camera={{ position: [0, 1.25, 3.3], fov: 32 }}
      onCreated={({ camera }) => camera.lookAt(0, 0.45, 0)}
      style={{ width: 150, height: 150 }}
    >
      <ambientLight intensity={0.55} color="#ffe9cf" />
      <hemisphereLight args={['#fff1d6', '#0b2a1e', 0.6]} />
      <directionalLight position={[2.5, 4, 3]} intensity={2.2} color="#fff0d8" />
      <directionalLight position={[-3, 1.5, -2]} intensity={1.2} color="#9fc7ff" />
      <pointLight position={[0, 1.6, 1.4]} intensity={mood === 'success' ? 6 : 0} color="#ffcf7a" distance={4} />
      <Spinner mood={mood} />
    </Canvas>
  );
}
