import { devWarn } from '../config/dev';
import { getConfig } from '../config/store';

/** What the helper chunk gives the loader. */
interface Helper {
  startAutoPick(): () => void;
}

// The helper is a separate chunk: this is the only place main code names it (D: G11-a, Q24).
// State is plain: nothing runs when this module loads.
const state: { stop: (() => void) | undefined; loading: boolean; importer: () => Promise<Helper> } = {
  stop: undefined,
  loading: false,
  importer: () => import('./auto-pick'),
};

/** Test only (not exported from `index.ts`): replaces the dynamic import, e.g. with one that fails. `null` restores it. */
export function setAutoPickImporter(importer: (() => Promise<Helper>) | null): void {
  state.importer = importer ?? (() => import('./auto-pick'));
}

/**
 * Starts or stops the auto-pick helper to match `autoPick`. Called after every config change.
 * The helper chunk is downloaded only when the setting is on. SSR: does nothing.
 * A chunk that fails to load leaves auto surfaces on css and never throws.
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
  let loaded: Promise<Helper>;
  try {
    loaded = state.importer();
  } catch (error) {
    loaded = Promise.reject(error);
  }
  loaded
    .then((helper) => {
      state.loading = false;
      // The setting may have been turned off (or on again) while the chunk was loading.
      if (getConfig().autoPick === true && !state.stop) state.stop = helper.startAutoPick();
    })
    .catch((error: unknown) => {
      state.loading = false;
      devWarn(`The auto-pick helper failed to load or start. Auto surfaces stay on css. ${String(error)}`);
    });
}
