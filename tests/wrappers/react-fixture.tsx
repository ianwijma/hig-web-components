// The page side of the React wrapper browser test (G25). Real React 19 (react-dom/client) renders the generated
// wrappers; each scenario is a small app the test mounts with `reactFixture.mount(name, options)` and then
// drives with real clicks and keys. Counters and values the apps observe are on `reactFixture`.
import { createRef, startTransition, StrictMode, useState, type ReactNode } from 'react';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { GlassTestEvents, GlassTestField } from 'virtual:test-wrapper';
import { tablerHome } from '../../packages/core/src/icons/tabler';
import { GlassBackdrop, GlassButton, GlassSurface, GlassSwitch, GlassTablerIcon, type GlassButtonProps, type GlassSwitchElement } from '../../packages/react/src/index';
import { closeGate, ConflictApp, gate, GradientApp, gradient as gradientValue, HydrationApp, SuspenseApp, TextApp } from './react-app';

export interface MountOptions {
  strict?: boolean;
  [key: string]: unknown;
}

const objectRef = createRef<GlassSwitchElement>();

const fixture = {
  objectRef,
  tablerHome,
  gradient: gradientValue,
  counts: {} as Record<string, number>,
  /** Values apps record: submitted form data, refs, cleanups. */
  seen: {} as Record<string, unknown>,
  /** Rerenders the mounted scenario with these options merged in. */
  update(_patch: Record<string, unknown>): void {},
  root: null as Root | null,
  bump(name: string): void {
    fixture.counts[name] = (fixture.counts[name] ?? 0) + 1;
  },
  mount(name: string, options: MountOptions = {}): void {
    fixture.unmount();
    fixture.counts = {};
    fixture.seen = {};
    const container = document.getElementById('root')!;
    const root = createRoot(container);
    fixture.root = root;
    const app = <Host scenario={name} initial={options} />;
    flushSync(() => root.render(options.strict ? <StrictMode>{app}</StrictMode> : app));
  },
  /** Hydrates server HTML already in #root. */
  hydrate(options: MountOptions = {}): void {
    fixture.unmount(false);
    fixture.counts = {};
    const under = document.getElementById('under-target');
    const app = <HydrationApp icon={tablerHome} under={under} bump={fixture.bump} />;
    fixture.root = hydrateRoot(document.getElementById('root')!, options.strict ? <StrictMode>{app}</StrictMode> : app);
  },
  /** Hydrates server HTML already in #root with a named app of react-app.tsx. */
  hydrateApp(name: 'conflict' | 'suspense' | 'text' | 'gradient', options: { label?: string } = {}): void {
    fixture.unmount(false);
    fixture.counts = {};
    fixture.seen = { recoverable: [] as string[] };
    if (name === 'suspense') closeGate();
    const app =
      name === 'conflict' ? <ConflictApp /> : name === 'gradient' ? <GradientApp /> : name === 'text' ? <TextApp label={options.label ?? ''} /> : <SuspenseApp onLateClick={() => bump('late-click')} />;
    fixture.root = hydrateRoot(document.getElementById('root')!, app, {
      onRecoverableError: (error) => (fixture.seen.recoverable as string[]).push(String((error as Error).message).slice(0, 80)),
    });
  },
  /** Lets the content of the Suspense boundary of the `suspense` app render. */
  openGate(): void {
    gate.open();
  },
  unmount(clear = true): void {
    const root = fixture.root;
    fixture.root = null;
    if (root) flushSync(() => root.unmount());
    if (clear) document.getElementById('root')!.innerHTML = '';
  },
};
export type ReactFixture = typeof fixture;

function Host({ scenario, initial }: { scenario: string; initial: MountOptions }) {
  const [options, set] = useState(initial);
  fixture.update = (patch) => flushSync(() => set((o) => ({ ...o, ...patch })));
  return scenarios[scenario]!(options);
}

const bump = fixture.bump;

function Controlled({ mode }: { mode: string }) {
  const [on, setOn] = useState(false);
  fixture.seen.state = on;
  if (mode === 'revert') return <GlassSwitch id="sw" checked={false} onChange={() => bump('change')} />;
  if (mode === 'accept') {
    return (
      <GlassSwitch
        id="sw"
        checked={on}
        onChange={(e) => {
          bump('change');
          setOn(e.currentTarget.checked);
        }}
      />
    );
  }
  if (mode === 'async') {
    return (
      <GlassSwitch
        id="sw"
        checked={on}
        onChange={(e) => {
          bump('change');
          const next = e.currentTarget.checked;
          setTimeout(() => setOn(next), 120);
        }}
      />
    );
  }
  if (mode === 'transition') {
    return (
      <GlassSwitch
        id="sw"
        checked={on}
        onChange={(e) => {
          bump('change');
          const next = e.currentTarget.checked;
          startTransition(() => setOn(next));
        }}
      />
    );
  }
  return <GlassSwitch id="sw" defaultChecked onChange={() => bump('change')} />;
}

/** A controlled text field of the synthetic wrapper: `accept` takes what is typed, `revert` ignores it. */
function Field({ mode }: { mode: string }) {
  const [text, setText] = useState('');
  return (
    <GlassTestField
      id="tf"
      value={text}
      onInput={(e) => {
        bump('input');
        fixture.seen.inputValue = e.currentTarget.value;
        if (mode === 'accept') setText(e.currentTarget.value);
      }}
    />
  );
}

const scenarios: Record<string, (o: MountOptions) => ReactNode> = {
  field: (o) => <Field mode={o.mode as string} />,
  // property or attribute, for each kind of prop
  props: (o) => (
    <div>
      <GlassButton id="btn" variant="glass" controlSize="small" colorScheme="dark" motionPress="snappy" form="f1" gestures={o.gestures as boolean} disabled={o.disabled as boolean}>
        <GlassTablerIcon id="icon" slot="icon" icon={tablerHome} />
        Save
      </GlassButton>
      <GlassSurface id="surface" radius="capsule" pressOrigin={{ x: 1, y: 2 }} under={document.getElementById('under-target')} />
      <GlassSwitch id="sw" defaultChecked={o.defaultChecked as boolean} defaultValue="v" />
    </div>
  ),
  backdrop: () => <GlassBackdrop id="bd" gradient={gradientValue as never} />,
  // a form-associated switch whose default value can be removed
  defaults: (o) => (
    <form id="f">
      <GlassSwitch id="sw" name="n" defaultChecked defaultValue={o.defaultValue as string | undefined} />
    </form>
  ),
  // native events on a switch inside a form
  events: () => (
    <form id="f">
      <GlassSwitch id="sw" name="n" onClick={() => bump('click')} onInput={() => bump('input')} onChange={() => bump('change')} />
    </form>
  ),
  // a submit button in a form
  form: (o) => (
    <form
      id="f"
      onSubmit={(e) => {
        bump('submit');
        const submitter = (e.nativeEvent as SubmitEvent).submitter;
        fixture.seen.submitter = submitter?.localName ?? null;
        fixture.seen.formData = [...new FormData(e.currentTarget, submitter).entries()];
        if (o.prevent) e.preventDefault();
      }}
    >
      <input name="a" defaultValue="1" />
      <div
        id="ancestor"
        onClick={
          o.stopAncestor
            ? (e) => {
                bump('ancestor');
                e.preventDefault();
              }
            : undefined
        }
      >
        <GlassButton id="btn" name="go" value="v1" onClick={() => bump('click')}>
          Go
        </GlassButton>
      </div>
    </form>
  ),
  controlled: (o) => <Controlled mode={o.mode as string} />,
  refs: () => (
    <div>
      <GlassSwitch id="sw" ref={objectRef} />
      <GlassButton
        id="btn"
        ref={(el) => {
          fixture.seen.callbackEl = el;
          fixture.bump('callback-ref');
          return () => fixture.bump('callback-cleanup');
        }}
      />
      <GlassSurface
        id="surface"
        ref={(el) => {
          fixture.seen.legacyEl = el;
        }}
      />
    </div>
  ),
  custom: (o) => (
    <GlassTestEvents
      id="te"
      level={o.level as number}
      onGlassFoo={(e) => {
        bump('glass-foo');
        fixture.seen.foo = e;
      }}
      onGlassBarBaz={o.noBarBaz ? undefined : (e) => bump(`glass-bar-baz:${e.detail.a}`)}
      onClick={() => bump('click')}
    />
  ),
  // one button: what it is made of depends on `variant` and `loading`
  button: (o) => (
    <GlassButton id="btn" variant={o.variant as GlassButtonProps['variant']} loading={o.loading as boolean | undefined}>
      Go
    </GlassButton>
  ),
  slots: () => (
    <GlassButton id="btn">
      <GlassTablerIcon id="icon" slot="icon" icon={tablerHome} />
      Label
    </GlassButton>
  ),
};

declare global {
  interface Window {
    reactFixture: ReactFixture;
  }
}
window.reactFixture = fixture;
