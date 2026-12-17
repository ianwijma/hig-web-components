// The app of the hydration test (G25). It runs on the server (renderToString in the test process, no DOM) and in
// the page (hydrateRoot, from react-fixture.tsx), so both render the same tree.
import { Suspense, use } from 'react';
import type { TablerIconData } from '../../packages/core/src/index';
import { GlassButton, GlassSurface, GlassSwitch, GlassTablerIcon } from '../../packages/react/src/index';
import { GlassTestEvents } from 'virtual:test-wrapper';

export interface HydrationAppProps {
  /** Object values: dropped from the server HTML, so hydration must set them. */
  icon: TablerIconData;
  under: Element | null;
  bump: (name: string) => void;
}

/** A switch whose server HTML says on (`defaultChecked`) while its controlled value says off. */
export function ConflictApp() {
  return <GlassSwitch id="sw" defaultChecked checked={false} onChange={() => {}} />;
}

/** The Suspense test: the content of the boundary waits for `gate` in the browser (the server does not wait). */
export const gate = { promise: Promise.resolve(), open: () => {} };
export function closeGate(): void {
  gate.promise = new Promise<void>((resolve) => (gate.open = resolve));
}
function Late() {
  if (typeof document !== 'undefined') use(gate.promise);
  return <GlassButton id="late">Late</GlassButton>;
}
export function SuspenseApp() {
  return (
    <div id="app">
      <GlassButton id="early">Early</GlassButton>
      <Suspense fallback={null}>
        <Late />
      </Suspense>
    </div>
  );
}

export function HydrationApp({ icon, under, bump }: HydrationAppProps) {
  return (
    <div id="app">
      <GlassSurface id="surface" radius="capsule" under={under}>
        <span>Surface</span>
      </GlassSurface>
      <GlassButton id="btn" variant="glass" controlSize="small" colorScheme="dark" onClick={() => bump('click')}>
        <GlassTablerIcon id="icon" slot="icon" icon={icon} textStyle="body" />
        Save
      </GlassButton>
      <GlassSwitch
        id="sw"
        name="n"
        defaultChecked
        onClick={() => bump('click-switch')}
        onInput={() => bump('input')}
        onChange={() => bump('change')}
      />
      <GlassTestEvents id="te" level={3} onGlassFoo={(e) => bump(`glass-foo:${e.detail}`)} onGlassBarBaz={(e) => bump(`glass-bar-baz:${e.detail.a}`)} />
    </div>
  );
}
