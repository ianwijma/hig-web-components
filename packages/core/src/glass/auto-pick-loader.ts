import { devWarn } from '../config/dev';
import { getConfig } from '../config/store';

// The helper is a separate chunk: this is the only place main code names it (D: G11-a, Q24).
// State is plain: nothing runs when this module loads.
const state: { stop: (() => void) | undefined; loading: boolean } = { stop: undefined, loading: false };

/**
 * Starts or stops the auto-pick helper to match `autoPick`. Called after every config change.
 * The helper chunk is downloaded only when the setting is on. SSR: does nothing.
 */
export function syncAutoPick(): void {
  if (typeof document === 'undefined') return;
  if (getConfig().autoPick !== true) {
    state.stop?.();
    state.stop = undefined;
    return;
  }
  if (state.stop || state.loading) return;
  state.loading = true;
  import('./auto-pick').then(
    (helper) => {
      state.loading = false;
      // The setting may have been turned off (or on again) while the chunk was loading.
      if (getConfig().autoPick === true && !state.stop) state.stop = helper.startAutoPick();
    },
    (error: unknown) => {
      state.loading = false;
      devWarn(`The auto-pick helper failed to load. Auto surfaces stay on css. ${String(error)}`);
    },
  );
}
