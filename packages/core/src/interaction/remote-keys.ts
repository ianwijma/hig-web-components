/**
 * Remote key map for TV remotes and game pads (G28).
 *
 * Same shape as the G12b key map: one table names which key does what, and the function is pure. It reads only
 * the key fields of the event and touches no DOM, so a plain object works in a unit test. Directions are
 * physical: a D-pad is geometric, so ArrowLeft is always left, also in a right-to-left page. Nothing here runs
 * at load (D: Q24).
 */

/** What a remote key asks for. */
export type GlassRemoteAction =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'select'
  | 'back'
  | 'playPause'
  | 'play'
  | 'pause'
  | 'stop'
  | 'fastForward'
  | 'rewind'
  | 'nextTrack'
  | 'previousTrack';

/** The remote key table: `event.key` to action. */
export const REMOTE_KEYS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  Enter: 'select',
  Escape: 'back',
  BrowserBack: 'back',
  GoBack: 'back',
  MediaPlayPause: 'playPause',
  MediaPlay: 'play',
  MediaPause: 'pause',
  MediaStop: 'stop',
  MediaFastForward: 'fastForward',
  MediaRewind: 'rewind',
  MediaTrackNext: 'nextTrack',
  MediaTrackPrevious: 'previousTrack',
} as const satisfies Record<string, GlassRemoteAction>;

/**
 * Fallback table for TV browsers that report `key` as `Unidentified` or with a name that is not in
 * {@link REMOTE_KEYS}: `event.keyCode` to action. The vendor codes come from the webOS and Tizen key docs.
 */
export const REMOTE_KEY_CODES: Readonly<Record<number, GlassRemoteAction>> = Object.freeze({
  37: 'left', // ArrowLeft
  38: 'up', // ArrowUp
  39: 'right', // ArrowRight
  40: 'down', // ArrowDown
  13: 'select', // Enter (OK button)
  461: 'back', // webOS Back
  10009: 'back', // Tizen Return (Back)
  415: 'play', // webOS and Tizen Play
  19: 'pause', // Pause
  10252: 'playPause', // Tizen MediaPlayPause
  413: 'stop', // webOS and Tizen Stop
  417: 'fastForward', // webOS and Tizen Fast forward
  412: 'rewind', // webOS and Tizen Rewind
});

/**
 * Maps a key event to a remote action, or undefined when the key is not a remote key.
 * Alt, Control and Meta shortcuts and keys that belong to an input method (IME) are never remote keys.
 * The `key` name wins; `keyCode` is read only when the name is not in the table.
 */
export function remoteAction(
  event: Pick<KeyboardEvent, 'key' | 'keyCode' | 'altKey' | 'ctrlKey' | 'metaKey' | 'isComposing'>,
): GlassRemoteAction | undefined {
  if (event.altKey || event.ctrlKey || event.metaKey) return undefined;
  if (event.isComposing || event.keyCode === 229) return undefined;
  // Own properties only: a key named `constructor` must not find an inherited member.
  if (Object.hasOwn(REMOTE_KEYS, event.key)) return REMOTE_KEYS[event.key as keyof typeof REMOTE_KEYS];
  return Object.hasOwn(REMOTE_KEY_CODES, event.keyCode) ? REMOTE_KEY_CODES[event.keyCode] : undefined;
}
