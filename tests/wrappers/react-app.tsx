// The app of the hydration test (G25). It runs on the server (renderToString in the test process, no DOM) and in
// the page (hydrateRoot, from react-fixture.tsx), so both render the same tree.
import { Suspense, use } from 'react';
import type { TablerIconData } from '../../packages/core/src/index';
import { tablerHome } from '../../packages/core/src/icons/tabler';
import { GlassBackdrop, GlassButton, GlassSurface, GlassSwitch, GlassTablerIcon } from '../../packages/react/src/index';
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
function Late({ onClick }: { onClick: () => void }) {
  if (typeof document !== 'undefined') use(gate.promise);
  return (
    <GlassButton id="late" variant="glass" controlSize="small" onClick={onClick}>
      <GlassTablerIcon id="late-icon" slot="icon" icon={tablerHome} />
      Late
    </GlassButton>
  );
}
/** An object value of a property that also has an attribute (`gradient`, JSON). */
export const gradient = { type: 'linear', angle: 135, stops: [[0, 'red'], [1, 'blue']] } as const;
export function GradientApp() {
  return <GlassBackdrop id="bd" gradient={gradient as never} />;
}
/** A text that differs between server and client: the one place a wrapper must not hide a real mismatch. */
export function TextApp({ label }: { label: string }) {
  return <GlassButton id="btn">{label}</GlassButton>;
}
export function SuspenseApp({ onLateClick = () => {} }: { onLateClick?: () => void }) {
  return (
    <div id="app">
      <GlassButton id="early">Early</GlassButton>
      <Suspense fallback={null}>
        <Late onClick={onLateClick} />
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
