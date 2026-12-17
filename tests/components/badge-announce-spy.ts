// Stands in for a11y/announce.ts inside the badge test bundle (see badge.test.ts): records every call, then does the real thing.
import { announce as real, type GlassAnnounceOptions } from '../../packages/core/src/a11y/announce';

export function announce(message: string, options?: GlassAnnounceOptions): void {
  const calls = ((window as unknown as { announced?: unknown[] }).announced ??= []);
  calls.push({ message, politeness: options?.politeness ?? 'polite' });
  real(message, options);
}
