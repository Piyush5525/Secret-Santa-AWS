import { Environment, Lightformer } from '@react-three/drei';

interface StudioLightsProps {
  /** Overall brightness multiplier. */
  intensity?: number;
  /** Warm key light position. */
  keyLight?: [number, number, number];
}

/**
 * Cinematic lighting rig: a procedural (offline) environment for reflections
 * on metal and lacquer, a warm key, a cool rim and a low ambient fill.
 */
export function StudioLights({ intensity = 1, keyLight = [4, 6, 5] }: StudioLightsProps) {
  return (
    <>
      <ambientLight intensity={0.12 * intensity} color="#9fb8a8" />
      <hemisphereLight args={['#ffe3b8', '#0b1d16', 0.35 * intensity]} />
      <spotLight
        position={keyLight}
        angle={0.55}
        penumbra={0.9}
        intensity={90 * intensity}
        color="#ffcf8a"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-6, 3, -4]} intensity={0.45 * intensity} color="#a9c4ff" />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={2.2} color="#ffd9a0" position={[4, 5, 4]} scale={[6, 3, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.9} color="#9cc3ff" position={[-6, 2, -3]} scale={[4, 6, 1]} target={[0, 0, 0]} />
        <Lightformer form="ring" intensity={1.6} color="#ffb85c" position={[0, 6, -6]} scale={3} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.4} color="#1d3a2e" position={[0, -4, 0]} rotation-x={Math.PI / 2} scale={[20, 20, 1]} />
      </Environment>
    </>
  );
}
