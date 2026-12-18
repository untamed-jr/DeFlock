import { useEffect, useState } from 'react';
import { useWindowDimensions } from 'react-native';

import {
  UNKNOWN_POSTURE,
  parseFoldPosture,
  sameFoldPosture,
  type FoldPostureState,
} from './FoldPosture.types';
import FoldPostureModule from './FoldPostureModule';

/** Reads the current posture once. Returns `unknown` when the native module is missing. */
export function getFoldPosture(): FoldPostureState {
  if (!FoldPostureModule) return UNKNOWN_POSTURE;
  try {
    return parseFoldPosture(FoldPostureModule.getPosture());
  } catch {
    return UNKNOWN_POSTURE;
  }
}

/**
 * The device's fold posture and, when a hinge divides the window, its rect in window
 * coordinates. Updates on native posture events and re-reads on window size changes,
 * because rotation can move the hinge without a posture change.
 */
export function useFoldPosture(): FoldPostureState {
  const [state, setState] = useState<FoldPostureState>(getFoldPosture);
  const { width, height } = useWindowDimensions();

  useEffect(() => {
    const module = FoldPostureModule;
    if (!module) return undefined;
    const subscription = module.addListener('onPostureChange', (payload) => {
      const next = parseFoldPosture(payload);
      setState((prev) => (sameFoldPosture(prev, next) ? prev : next));
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!FoldPostureModule) return;
    const next = getFoldPosture();
    setState((prev) => (sameFoldPosture(prev, next) ? prev : next));
  }, [width, height]);

  return state;
}
