import { NativeModule, requireOptionalNativeModule } from 'expo';

import type { FoldPostureEvents, NativeFoldPosturePayload } from './FoldPosture.types';

declare class FoldPostureNativeModule extends NativeModule<FoldPostureEvents> {
  /** Synchronous read of the latest posture and dividing hinge. */
  getPosture(): NativeFoldPosturePayload;
}

/**
 * The native module, or `null` when it isn't in the binary: Jest, Expo Go, web, or a
 * development build made before this module was added. Callers fall back to `unknown`.
 */
const FoldPostureModule = requireOptionalNativeModule<FoldPostureNativeModule>('FoldPosture');

export default FoldPostureModule;
