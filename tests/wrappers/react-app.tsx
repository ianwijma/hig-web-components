// The app of the hydration test (G25). It runs on the server (renderToString in the test process, no DOM) and in
// the page (hydrateRoot, from react-fixture.tsx), so both render the same tree.
import { Suspense, use, useState } from 'react';
import type { TablerIconData } from '../../packages/core/src/index';
import { tablerHome } from '../../packages/core/src/icons/tabler';
import { GlassBackdrop, GlassButton, GlassScrollView, GlassSeparator, GlassSurface, GlassSwitch, GlassTablerIcon } from '../../packages/react/src/index';
import { GlassTestEvents } from 'virtual:test-wrapper';

/** A scroll view that overflows, with a separator in it (S04). It runs on the server and in the page (hydration). */
export function ScrollApp({ bump }: { bump: (name: string) => void }) {
  return (
    <div id="app">
      <GlassScrollView
        id="sv"
        aria-label="Inbox"
        edgeEffect="hard"
        style={{ display: 'block', blockSize: '100px' }}
        onScroll={() => bump('scroll')}
        onScrollEnd={() => bump('scrollend')}
      >
        {Array.from({ length: 12 }, (_, index) => (
          <div key={index} style={{ blockSize: '30px' }}>
            Row {index}
          </div>
        ))}
        <GlassSeparator id="sep" inset="leading" />
      </GlassScrollView>
    </div>
  );
}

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

/** A switch with the non-delegated event props named in `on` (and their Capture variants named in `capture`); each handler
 *  counts `<prop>:<gen>`, a capture handler `<prop>Capture`. Used by the client scenario and the hydration test. */
export function nonDelegatedProps(on: string[], capture: string[], gen: number, bump: (name: string, event?: unknown) => void): object {
  const props: Record<string, (e: unknown) => void> = {};
  for (const p of on) props[p] = (e) => bump(`${p}:${gen}`, e);
  for (const p of capture) props[`${p}Capture`] = (e) => bump(`${p}Capture`, e);
  return props;
}
export function NonDelegatedApp({ on, capture, bump }: { on: string[]; capture: string[]; bump: (name: string, event?: unknown) => void }) {
  return (
    <form id="f">
      <GlassSwitch id="sw" name="n" {...nonDelegatedProps(on, capture, 0, bump)} />
    </form>
  );
}

/** A form with a switch and a native checkbox, both on, and a reset button. `controlled`: both follow the state `on`;
 *  otherwise the switch is uncontrolled (`defaultChecked`). `prevent`: the form's onReset cancels the reset. */
export function ResetApp({ controlled, prevent, bump }: { controlled: boolean; prevent: boolean; bump: (name: string) => void }) {
  const [on, setOn] = useState(true);
  return (
    <>
      <form
        id="f"
        onReset={(e) => {
          bump('reset');
          if (prevent) e.preventDefault();
        }}
      >
        {controlled ? (
          <>
            <GlassSwitch id="sw" name="n" checked={on} onChange={(e) => setOn(e.currentTarget.checked)} />
            <input id="nat" type="checkbox" checked={on} onChange={(e) => setOn(e.currentTarget.checked)} />
          </>
        ) : (
          <GlassSwitch id="sw" name="n" defaultChecked />
        )}
        <button id="rs" type="reset">
          Reset
        </button>
      </form>
      <form id="f2" />
    </>
  );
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
