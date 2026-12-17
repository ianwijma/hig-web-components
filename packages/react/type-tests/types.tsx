// Type fixture of the React wrappers (G25): what an app may write compiles, what it must not write is an error.
// Every `@ts-expect-error` must be needed: tsc fails when a line below it has no error.
import { createRef } from 'react';
import { GlassButton, GlassSpinner, GlassSwitch, GlassSurface, type GlassButtonElement, type GlassSwitchElement } from '../src/index';
import { createWrapper, type WrapperProps } from '../src/runtime';

const buttonRef = createRef<GlassButtonElement>();

export const fine = (
  <>
    <GlassButton ref={buttonRef} variant="glass-prominent" controlSize="small" colorScheme="dark" form="f1" gestures className="x" aria-label="Go" onClick={(e) => e.currentTarget.variant}>
      Save
    </GlassButton>
    <GlassSwitch defaultChecked checked={false} onChange={(e) => e.currentTarget.checked} onInput={() => {}} ref={(el: GlassSwitchElement | null) => void el?.checkValidity()} />
    <GlassSurface radius="capsule" pressOrigin={{ x: 1, y: 2 }} under={null} />
    <GlassSpinner />
  </>
);

// @ts-expect-error a variant that does not exist
export const wrongVariant = <GlassButton variant="nope" />;

// @ts-expect-error a prop that does not exist
export const unknownProp = <GlassButton nope="x" />;

// @ts-expect-error a readonly property is not a prop
export const readonlyProp = <GlassButton resolvedPlatform="ios" />;

// @ts-expect-error an attribute-only setting has the type of its attribute
export const wrongAttribute = <GlassButton colorScheme="purple" />;

// @ts-expect-error the ref is typed with the element class
export const wrongRef = <GlassButton ref={createRef<HTMLDivElement>()} />;

// @ts-expect-error a switch has no variant
export const otherComponent = <GlassSwitch variant="glass" />;

// A custom event prop is typed with its detail. No pilot element has one yet, so this is the shape the generator
// writes (tests/wrappers/react-generator.test.ts) on top of createWrapper.
interface FooProps extends WrapperProps<HTMLElement, 'onGlassFoo'> {
  onGlassFoo?: (event: CustomEvent<number>) => void;
}
const Foo = createWrapper<HTMLElement, FooProps>({ tag: 'x-foo', element: class extends HTMLElement { static tagName = 'x-foo'; }, displayName: 'Foo', properties: {}, defaults: {}, attributes: {}, offWhenFalse: [], events: { onGlassFoo: 'glass-foo' }, value: null });

export const eventOk = <Foo onGlassFoo={(e) => e.detail.toFixed()} />;

// @ts-expect-error the handler is typed with the detail of the event
export const wrongEvent = <Foo onGlassFoo={(e: CustomEvent<string>) => e.detail} />;
