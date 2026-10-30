/** Android and the web have no Liquid Glass: the app draws its translucent fallback there. */
export function liquidGlassSupported(): boolean {
  return false;
}

export function useNativeGlass(): boolean {
  return false;
}
