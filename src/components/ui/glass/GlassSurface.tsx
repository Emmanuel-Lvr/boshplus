import { FallbackSurface } from './fallback';
import type { GlassSurfaceProps } from './types';

/** Android and web: Apple's Liquid Glass does not exist here, so this is the translucent, elevated fallback with the same shape and tint. */
export function GlassSurface(props: GlassSurfaceProps) {
  return <FallbackSurface {...props} />;
}
