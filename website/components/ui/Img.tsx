import { getImageProps, type ImageProps } from 'next/image';

/**
 * next/image without the client component: the same optimised src/srcset/sizes and lazy loading (from
 * getImageProps), rendered as a plain <img>, so it costs nothing to hydrate. Use it for every image except a
 * `priority` one (that needs <Image> for its preload) or one with a blur placeholder.
 */
export function Img(props: ImageProps) {
  const {
    props: { alt, ...img },
  } = getImageProps(props);
  // eslint-disable-next-line @next/next/no-img-element -- this is next/image's own output, without the client component
  return <img alt={alt} {...img} />;
}
