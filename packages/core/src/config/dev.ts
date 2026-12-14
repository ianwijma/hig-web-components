declare const process: { env: { NODE_ENV?: string } };

/**
 * True in a development build. Vite lib mode keeps `process.env.NODE_ENV`, so the
 * app's bundler decides. With no bundler (no `process`) it is a dev build.
 */
export function isDev(): boolean {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    return true;
  }
}

/** Logs a warning with the `[glass]` prefix, in dev builds only. */
export function devWarn(message: string): void {
  if (isDev()) console.warn('[glass] ' + message);
}
