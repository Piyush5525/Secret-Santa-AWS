import { Snow } from '../components/Snow';
import { Bokeh } from '../components/Bokeh';

/** Lightweight snow + bokeh atmosphere for CTA and auth backdrops. */
export default function AmbientScene() {
  return (
    <>
      <Bokeh z={-14} count={34} spread={[26, 12]} size={10} />
      <Snow count={700} speed={0.45} size={0.7} center={[0, 2, -4]} area={[24, 14, 12]} />
    </>
  );
}
