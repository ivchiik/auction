import type { ImageLoadEventData } from "expo-image";
import { useCallback, useState } from "react";

interface LoadState {
  key: string | null;
  hasLoaded: boolean;
  hasFailed: boolean;
  /** Width over height of the loaded picture, when the platform reports it. */
  ratio: number | null;
}

const freshState = (key: string | null): LoadState => ({
  key,
  hasLoaded: false,
  hasFailed: false,
  ratio: null,
});

/**
 * Load state of one image source. State recorded for another key is ignored without an effect,
 * so a quick card change starts fresh and a late event from the previous picture changes nothing.
 */
export const useImageLoad = (key: string | null) => {
  const [state, setState] = useState<LoadState>(() => freshState(key));
  const current = state.key === key ? state : freshState(key);

  const handleLoad = useCallback(
    ({ source }: ImageLoadEventData) => {
      const ratio = source.width > 0 && source.height > 0 ? source.width / source.height : null;
      setState({ key, hasLoaded: true, hasFailed: false, ratio });
    },
    [key]
  );
  const handleError = useCallback(
    () => setState({ key, hasLoaded: false, hasFailed: true, ratio: null }),
    [key]
  );

  return {
    hasLoaded: current.hasLoaded,
    hasFailed: current.hasFailed,
    ratio: current.ratio,
    handleLoad,
    handleError,
  };
};
