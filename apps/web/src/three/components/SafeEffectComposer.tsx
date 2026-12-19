import { useEffect, useState, type ComponentProps } from 'react';
import { useThree } from '@react-three/fiber';
import { EffectComposer } from '@react-three/postprocessing';

const contextUsable = (gl: { getContext(): WebGLRenderingContext | WebGL2RenderingContext }) =>
  gl.getContext().getContextAttributes() !== null;

/**
 * EffectComposer that steps aside while the WebGL context is lost. A lost context reports its
 * attributes as null, and the composer would crash reading them ("reading 'alpha'"). The glow and
 * vignette come back on their own if the browser restores the context.
 */
export function SafeEffectComposer(props: ComponentProps<typeof EffectComposer>) {
  const gl = useThree((s) => s.gl);
  const [usable, setUsable] = useState(() => contextUsable(gl));

  useEffect(() => {
    const canvas = gl.domElement;
    const lost = () => setUsable(false);
    const restored = () => setUsable(contextUsable(gl));
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', restored);
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
    };
  }, [gl]);

  return usable ? <EffectComposer {...props} /> : null;
}
