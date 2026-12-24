// The page side of the React wrapper browser test (G25). Real React 19 (react-dom/client) renders the generated
// wrappers; each scenario is a small app the test mounts with `reactFixture.mount(name, options)` and then
// drives with real clicks and keys. Counters and values the apps observe are on `reactFixture`.
import { Activity, createRef, startTransition, StrictMode, useState, type ReactNode } from 'react';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import { createPortal, flushSync, useFormStatus } from 'react-dom';
import { GlassTestEvents, GlassTestField } from 'virtual:test-wrapper';
import { tablerHome } from '../../packages/core/src/icons/tabler';
import { GlassActionSheet, GlassActivityView, GlassAlert, GlassBackdrop, GlassButton, GlassColorPicker, GlassColorWell, GlassColumnView, GlassCommandPalette, GlassCountdownPicker, GlassDateWheelPicker, GlassDigitEntry, GlassImageWell, GlassKeyboardAccessory, GlassListRow, GlassMenu, GlassMenuItem, GlassNavBar, GlassNavStack, GlassPanel, GlassPicker, GlassPopUpButton, GlassSurface, GlassSwitch, GlassTablerIcon, GlassTree, GlassTreeItem, type GlassButtonProps, type GlassCommandPaletteElement, type GlassKeyboardAccessoryElement, type GlassSwitchElement } from '../../packages/react/src/index';
import { closeGate, ConflictApp, gate, GradientApp, gradient as gradientValue, HydrationApp, NonDelegatedApp, nonDelegatedProps, ResetApp, ScrollApp, SuspenseApp, TextApp } from './react-app';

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
  bump(name: string, event?: unknown): void {
    fixture.counts[name] = (fixture.counts[name] ?? 0) + 1;
    // the target is read now: the browser clears it when the dispatch is over (it does for some events)
    if (event !== undefined) fixture.seen[name] = { event, target: (event as Event).target };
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
  hydrateApp(name: 'conflict' | 'suspense' | 'text' | 'gradient' | 'nd' | 'reset' | 'scroll', options: { label?: string; on?: string[]; capture?: string[]; controlled?: boolean } = {}): void {
    fixture.unmount(false);
    fixture.counts = {};
    fixture.seen = { recoverable: [] as string[] };
    if (name === 'suspense') closeGate();
    const app =
      name === 'conflict' ? (
        <ConflictApp />
      ) : name === 'gradient' ? (
        <GradientApp />
      ) : name === 'text' ? (
        <TextApp label={options.label ?? ''} />
      ) : name === 'scroll' ? (
        <ScrollApp bump={fixture.bump} />
      ) : name === 'reset' ? (
        <ResetApp controlled={!!options.controlled} prevent={false} bump={fixture.bump} />
      ) : name === 'nd' ? (
        <NonDelegatedApp on={options.on ?? []} capture={options.capture ?? []} bump={fixture.bump} />
      ) : (
        <SuspenseApp onLateClick={() => bump('late-click')} />
      );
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
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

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

/** A pop-up button with a controlled `value` and an `onChange`, inside a form. */
function ControlledPopUp({ mode }: { mode: string }) {
  const [value, setValue] = useState('p');
  return (
    <form id="f">
      <GlassPopUpButton
        id="pop"
        name="fruit"
        platform="ios"
        aria-label="Fruit"
        value={value}
        onInput={() => bump('input')}
        onChange={(e) => {
          bump('change');
          fixture.seen.value = e.currentTarget.value;
          if (mode === 'accept') setValue(e.currentTarget.value);
        }}
      >
        Fruit
        <GlassMenu slot="menu" id="m" label="Fruit" platform="ios">
          <GlassMenuItem id="ia" type="radio" value="a">
            Apple
          </GlassMenuItem>
          <GlassMenuItem id="ip" type="radio" value="p">
            Pear
          </GlassMenuItem>
          <GlassMenuItem id="iz" type="radio" value="z">
            Plum
          </GlassMenuItem>
        </GlassMenu>
      </GlassPopUpButton>
    </form>
  );
}

/** A switch rendered through a portal into #under-target: registration, events and the controlled revert must work there. */
function Portaled() {
  const [on, setOn] = useState(false);
  return createPortal(
    <GlassSwitch id="sw" checked={on} onChange={() => bump('change')} onToggle={() => bump('toggle')} onLoad={() => bump('load')} />,
    document.getElementById('under-target')!,
  );
}

/** A form with an action (React 19 resets the form when the action is done), a controlled switch and useFormStatus. */
function PendingNote() {
  const { pending } = useFormStatus();
  if (pending) bump('pending');
  return null;
}
function ActionForm() {
  const [on, setOn] = useState(true);
  return (
    <form
      id="f"
      action={async (data) => {
        bump('action');
        fixture.seen.submitted = [...data.entries()];
        await new Promise((r) => setTimeout(r, 30));
      }}
    >
      <GlassSwitch id="sw" name="n" checked={on} onChange={(e) => setOn(e.currentTarget.checked)} />
      <PendingNote />
    </form>
  );
}

/** Activity: a controlled switch with a native-event handler, hidden and shown again. */
function Hideable({ hidden }: { hidden: boolean }) {
  const [on, setOn] = useState(false);
  return (
    <Activity mode={hidden ? 'hidden' : 'visible'}>
      <GlassSwitch id="sw" checked={on} onChange={(e) => setOn(e.currentTarget.checked)} onToggle={() => bump('toggle')} />
    </Activity>
  );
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

const FILES = [
  { id: 'docs', label: 'Docs', children: [{ id: 'notes', label: 'Notes' }] },
  { id: 'readme', label: 'Readme' },
];

const COLOR_STRINGS = { grid: 'Raster' };

/** A colour well and picker that share one controlled value, a picker whose value never changes, and an image well (S30). */
function ColorImage() {
  const [tint, setTint] = useState('#0088ff');
  fixture.seen.state = tint;
  return (
    <div>
      <GlassColorWell id="well" aria-label="Tint" value={tint} onInput={(e) => setTint(e.currentTarget.value)} onChange={() => bump('well')} />
      <GlassColorPicker
        id="picker"
        aria-label="Picker"
        strings={COLOR_STRINGS}
        value={tint}
        // The picker changes live: a controlled value is enforced after every `input`, so it is taken there, as with the slider.
        onInput={(e) => setTint(e.currentTarget.value)}
        onChange={() => bump('picker')}
      />
      <GlassColorPicker id="fixed" aria-label="Fixed" value="#112233" onChange={() => bump('fixed')} />
      <GlassImageWell
        id="photo"
        aria-label="Photo"
        onChange={(e) => {
          bump('photo');
          fixture.seen.photo = e.currentTarget.file?.name;
        }}
      />
    </div>
  );
}

/** A navigation stack whose path is app state: a push adds a name, `change` takes the path back from the stack (S33). */
function Navigation() {
  const [path, setPath] = useState<readonly string[]>(['home']);
  fixture.seen.state = path.join(' ');
  return (
    <GlassNavStack
      id="nav"
      path={path}
      style={{ inlineSize: 400, blockSize: 300 }}
      onChange={(e) => {
        if (e.target !== e.currentTarget) return;
        bump('change');
        setPath([...e.currentTarget.path]);
      }}
    >
      {path.map((name) => (
        <section key={name} id={`s-${name}`} data-screen={name} aria-label={name}>
          <GlassNavBar heading={name} largeTitle>
            <button slot="trailing" type="button" onClick={() => setPath([...path, 'mail'])}>
              Next
            </button>
          </GlassNavBar>
        </section>
      ))}
    </GlassNavStack>
  );
}

/** A tree and a column view that share one controlled value (S17). */
function Hierarchy() {
  const [file, setFile] = useState('notes');
  fixture.seen.state = file;
  const choose = (name: string) => (e: { currentTarget: { value: string } }) => {
    bump(name);
    setFile(e.currentTarget.value);
  };
  return (
    <div>
      <GlassTree id="tree" aria-label="Tree" selection="single" value={file} onChange={choose('tree')}>
        <GlassTreeItem value="docs" expanded>
          Docs
          <GlassTreeItem id="tree-notes" value="notes">
            Notes
          </GlassTreeItem>
        </GlassTreeItem>
        <GlassTreeItem value="readme">Readme</GlassTreeItem>
      </GlassTree>
      <GlassColumnView id="columns" label="Columns" items={FILES} value={file} onChange={choose('columns')} />
    </div>
  );
}

/** The wheel pickers (S27): two on one controlled value, one whose app refuses every change, and one that keeps its own value. */
function Wheels() {
  const [time, setTime] = useState('10:30');
  fixture.seen.state = time;
  const choose = (name: string) => (e: { currentTarget: { value: string } }) => {
    bump(name);
    setTime(e.currentTarget.value);
  };
  return (
    <div>
      <GlassDateWheelPicker id="time" lang="nl-NL" aria-label="Time" mode="time" value={time} onChange={choose('time')} />
      <GlassCountdownPicker id="timer" lang="nl-NL" aria-label="Timer" value={time} onChange={choose('timer')} />
      <GlassPicker id="refused" aria-label="Refused" value="b" onChange={() => bump('refused')}>
        <option value="a">A</option>
        <option value="b">B</option>
      </GlassPicker>
      <GlassPicker id="own" aria-label="Own" defaultValue="b" onChange={() => bump('own')}>
        <option value="a">A</option>
        <option value="b">B</option>
      </GlassPicker>
    </div>
  );
}

/** A controlled digit entry and a keyboard accessory for it (S26): `accept` takes what is typed, `revert` ignores it. */
function Code({ mode }: { mode: string }) {
  const [code, setCode] = useState('12');
  const bar = createRef<GlassKeyboardAccessoryElement>();
  fixture.seen.state = code;
  return (
    <div>
      <GlassDigitEntry
        id="code"
        aria-label="PIN"
        length={4}
        secure
        value={code}
        onInput={(e) => {
          bump('input');
          if (mode === 'accept') setCode(e.currentTarget.value);
        }}
        onChange={() => bump('change')}
      />
      <GlassKeyboardAccessory id="bar" ref={bar} htmlFor="code" label="PIN tools">
        <GlassButton id="done" slot="trailing" onClick={() => bar.current?.dismiss()}>
          Done
        </GlassButton>
      </GlassKeyboardAccessory>
    </div>
  );
}

/** A command palette whose app does the search (S31): it reads `query` on input and renders the rows. */
function Palette() {
  const [query, setQuery] = useState('');
  return (
    <GlassCommandPalette
      id="palette"
      aria-label="Commands"
      filter="none"
      emptyLabel="Nothing"
      onInput={(e) => setQuery((e.currentTarget as GlassCommandPaletteElement).query)}
      onClose={(e) => {
        bump('close');
        fixture.seen.command = (e.currentTarget as GlassCommandPaletteElement).returnValue;
        // The palette empties its own query without an event, as any change from code.
        setQuery('');
      }}
    >
      {['new', 'open', 'zoom'].filter((name) => name.includes(query)).map((name) => (
        <GlassListRow key={name} value={name} keywords={`k-${name}`} onClick={() => bump(`click-${name}`)}>
          {name}
        </GlassListRow>
      ))}
    </GlassCommandPalette>
  );
}

const scenarios: Record<string, (o: MountOptions) => ReactNode> = {
  palette: () => <Palette />,
  wheels: () => <Wheels />,
  code: (o) => <Code mode={o.mode as string} />,
  hierarchy: () => <Hierarchy />,
  colorImage: () => <ColorImage />,
  navigation: () => <Navigation />,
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
  // a scroll view with handlers for the native scroll and scrollend (S04)
  scroll: () => <ScrollApp bump={bump} />,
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
  portal: () => <Portaled />,
  action: () => <ActionForm />,
  activity: (o) => <Hideable hidden={!!o.hidden} />,
  reset: (o) => <ResetApp controlled={!!o.controlled} prevent={!!o.prevent} bump={bump} />,
  // non-delegated events (invalid, toggle, load, media...) on a switch in a form
  nd: (o) => (
    <form id="f">
      <GlassSwitch id="sw" name="n" required={!!o.required} {...nonDelegatedProps((o.on as string[]) ?? [], (o.capture as string[]) ?? [], (o.gen as number) ?? 0, bump)} />
    </form>
  ),
  // the same children under a native <div> and under a wrapper: the handlers of the parent must see the same child events
  children: () => {
    const on = (id: string) => ({
      onLoad: () => bump(`${id}:load`),
      onError: () => bump(`${id}:error`),
      onToggle: () => bump(`${id}:toggle`),
      onClose: () => bump(`${id}:close`),
      onCancel: () => bump(`${id}:cancel`),
      onPlay: () => bump(`${id}:play`),
    });
    const kids = (id: string) => (
      <>
        <img id={`${id}-img`} src={PIXEL} alt="" />
        <details id={`${id}-details`}>
          <summary>s</summary>
        </details>
        <dialog id={`${id}-dialog`} />
        <video id={`${id}-video`} />
      </>
    );
    return (
      <div>
        <div id="nat" {...on('nat')}>
          {kids('nat')}
        </div>
        <GlassButton id="host" {...on('host')}>
          {kids('host')}
        </GlassButton>
      </div>
    );
  },
  // a wrapper inside a wrapper, both with onLoad; the inner one holds the image
  nested: () => (
    <GlassButton id="outer" onLoad={() => bump('outer:load')}>
      <GlassSurface id="inner" onLoad={() => bump('inner:load')}>
        <img id="img" src={PIXEL} alt="" />
      </GlassSurface>
    </GlassButton>
  ),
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
  // S19 B2: a pop-up button with a controlled `value`: `accept` stores what the user chose, `revert` ignores it
  'pop-up': (o) => <ControlledPopUp mode={o.mode as string} />,
  // S12 review B1: React 19 sets `value` as a property on the buttons of an alert
  'alert-value': () => (
    <GlassAlert id="alert" heading="Delete?" platform="ios">
      <GlassButton id="keep" buttonRole="cancel" value="keep">
        Cancel
      </GlassButton>
      <GlassButton id="delete" buttonRole="primary" value="delete">
        Delete
      </GlassButton>
    </GlassAlert>
  ),
  // S21: both dialogs through the wrappers, with a value, an object property (`files`) and `onClose`
  'action-sheet': () => (
    <GlassActionSheet id="sheet" heading="Keep?" platform="ios" onClose={() => bump('close')}>
      <GlassButton id="save" value="save">
        Save
      </GlassButton>
    </GlassActionSheet>
  ),
  'activity-view': () => <GlassActivityView id="view" heading="Trip" share="apple" platform="ios" files={[new File(['a'], 'a.txt')]} onClose={() => bump('close')} />,
  // S22: a panel with its place and size as numbers, and `onClose`
  panel: () => (
    <GlassPanel id="panel" heading="Fonts" x={40} y={30} width={300} onClose={() => bump('close')}>
      <input id="field" />
    </GlassPanel>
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
