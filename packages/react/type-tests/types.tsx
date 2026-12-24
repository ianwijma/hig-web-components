// Type fixture of the React wrappers (G25): what an app may write compiles, what it must not write is an error.
// Every `@ts-expect-error` must be needed: tsc fails when a line below it has no error.
import { createRef, type FormEvent } from 'react';
import { tablerSettings } from '../../core/src/icons/tabler';
import {
  GlassBadge,
  GlassButton,
  GlassBox,
  GlassButtonGroup,
  GlassCheckbox,
  GlassChip,
  GlassCard,
  GlassCarousel,
  GlassCollection,
  GlassCollectionItem,
  GlassCountdownPicker,
  GlassDateWheelPicker,
  GlassPicker,
  type GlassPickerElement,
  GlassColorPicker,
  GlassColorWell,
  GlassImageWell,
  GlassAccordion,
  GlassCommandPalette,
  GlassDigitEntry,
  GlassDisclosureButton,
  GlassDisclosureChevron,
  GlassDisclosureGroup,
  GlassDisclosureTriangle,
  GlassEffectGroup,
  GlassFormRow,
  GlassIconButton,
  GlassInspector,
  GlassKeyboardAccessory,
  GlassLink,
  GlassList,
  GlassListRow,
  GlassListSection,
  GlassProgressBar,
  GlassProgressCircle,
  GlassRadio,
  GlassRadioGroup,
  GlassRating,
  GlassRefreshControl,
  GlassScrollView,
  GlassSegment,
  GlassSegmentedControl,
  GlassSeparator,
  GlassSidebar,
  GlassSidebarItem,
  GlassSkeleton,
  GlassSlider,
  GlassSpinner,
  GlassSplitPane,
  GlassSplitView,
  GlassStepper,
  GlassSwipeActions,
  GlassSwitch,
  GlassSurface,
  GlassToggleButton,
  type GlassAccordionElement,
  type GlassCommandPaletteElement,
  type GlassDigitEntryElement,
  type GlassKeyboardAccessoryElement,
  type GlassDisclosureButtonElement,
  type GlassDisclosureGroupElement,
  type GlassButtonElement,
  type GlassBoxElement,
  type GlassCollectionElement,
  type GlassButtonGroupElement,
  type GlassCardElement,
  type GlassEffectGroupElement,
  type GlassIconButtonElement,
  type GlassInspectorElement,
  type GlassLinkElement,
  type GlassListElement,
  type GlassRatingElement,
  type GlassScrollViewElement,
  type GlassSegmentedControlElement,
  type GlassSeparatorElement,
  type GlassSidebarElement,
  type GlassSidebarItemElement,
  type GlassSliderElement,
  type GlassSplitPaneElement,
  type GlassSplitViewElement,
  type GlassStepperElement,
  type GlassSwipeActionsElement,
  type GlassSwitchElement,
} from '../src/index';
import { createWrapper, type WrapperProps } from '../src/runtime';

// S27: the wheel pickers take a value, a name and the look of the band; the date ones also a range and a step.
export const wheelPickers = (
  <>
    <GlassPicker name="size" defaultValue="m" variant="glass" onChange={(e) => e.currentTarget.values} ref={(el: GlassPickerElement | null) => void el?.checkValidity()}>
      <option value="m">Medium</option>
    </GlassPicker>
    <GlassDateWheelPicker mode="date-time" min="2026-01-01T00:00" minuteInterval={5} value="2026-12-24T17:30" onChange={(e) => e.currentTarget.valueAsNumber} />
    <GlassCountdownPicker max="04:00" onInput={(e) => e.currentTarget.value} />
  </>
);

// @ts-expect-error not a mode
export const wrongDateMode = <GlassDateWheelPicker mode="month" />;

const buttonRef = createRef<GlassButtonElement>();

export const fine = (
  <>
    <GlassButton ref={buttonRef} variant="glass-prominent" controlSize="small" colorScheme="dark" form="f1" gestures className="x" aria-label="Go" onClick={(e) => e.currentTarget.variant}>
      Save
    </GlassButton>
    <GlassSwitch defaultChecked checked={false} onChange={(e) => e.currentTarget.checked} onInput={() => {}} ref={(el: GlassSwitchElement | null) => void el?.checkValidity()} />
    <GlassSlider min="0" max="10" step="any" defaultValue="4" value="5" onChange={(e) => e.currentTarget.value} onInput={() => {}} ref={(el: GlassSliderElement | null) => void el?.checkValidity()} />
    <GlassStepper min="0" max="10" step="2" defaultValue="4" variant="glass" noAutorepeat onChange={(e) => e.currentTarget.value} onInput={() => {}} ref={(el: GlassStepperElement | null) => void el?.checkValidity()} />
    <GlassSurface radius="capsule" pressOrigin={{ x: 1, y: 2 }} under={null} />
    <GlassSpinner />
    <GlassBadge count={3} max={9} size="small" variant="plain" label="3 unread messages">
      <GlassSpinner />
    </GlassBadge>
    <GlassDisclosureTriangle open textStyle="headline" scale="small" />
    <GlassDisclosureChevron open={false} />
    <GlassToggleButton defaultPressed variant="glass" name="bold" onChange={(e) => e.currentTarget.pressed}>
      Bold
    </GlassToggleButton>
    <GlassChip selectable removable defaultSelected removeLabel="Remove" onGlassRemove={(e) => e.detail} onChange={(e) => e.currentTarget.selected}>
      Swift
    </GlassChip>
    <GlassCheckbox defaultChecked indeterminate name="agree" onChange={(e) => e.currentTarget.checked}>
      Agree
    </GlassCheckbox>
    <GlassRadioGroup name="size" label="Size" orientation="horizontal" value="a">
      <GlassRadio value="a" checked onChange={(e) => e.currentTarget.checked}>
        A
      </GlassRadio>
    </GlassRadioGroup>
    <GlassProgressBar value={0.5} max={1} label="Upload" valueText="50 percent" controlSize="small" />
    <GlassProgressCircle label="Loading" controlSize="large" />
    <GlassSkeleton loading shape="text" lines={3}>
      Content
    </GlassSkeleton>
    <GlassRefreshControl refreshing={false} disabled={false} onGlassRefresh={(e) => e.waitUntil(Promise.resolve())}>
      <GlassScrollView />
    </GlassRefreshControl>
  </>
);

// S06: the icon button takes the icon as data, a label, and the button looks; its ref is the element class.
export const iconButton = (
  <GlassIconButton ref={createRef<GlassIconButtonElement>()} icon={tablerSettings} label="Settings" variant="glass" buttonRole="primary" controlSize="small" type="button" loading onClick={(e) => e.currentTarget.icon} />
);

// S06: the link takes the anchor attributes and `underline`; its ref is the element class.
export const link = (
  <GlassLink ref={createRef<GlassLinkElement>()} href="/terms" target="_blank" rel="noopener" download="" hreflang="nl" referrerpolicy="no-referrer" underline="hover" onClick={(e) => e.currentTarget.href}>
    Terms
  </GlassLink>
);

// @ts-expect-error an underline that does not exist
export const wrongUnderline = <GlassLink underline="wavy" />;

// S18: the box takes `label`; the card takes the anchor attributes. Their refs are the element classes.
export const box = (
  <GlassBox ref={createRef<GlassBoxElement>()} label="Account" aria-label="Account" platform="macos">
    <span slot="label">Account</span>
    Content
  </GlassBox>
);
export const card = (
  <GlassCard ref={createRef<GlassCardElement>()} href="/plans/pro" target="_blank" rel="noopener" onClick={(e) => e.currentTarget.href}>
    Pro plan
  </GlassCard>
);

// S18: the disclosure tags take `open` and `name`; the toggle handler gets a ToggleEvent; the refs are the element classes.
export const disclosure = (
  <GlassAccordion ref={createRef<GlassAccordionElement>()}>
    <GlassDisclosureGroup ref={createRef<GlassDisclosureGroupElement>()} label="More" open name="n" onToggle={(e) => e.newState}>
      <span slot="label">More</span>
      Content
    </GlassDisclosureGroup>
    <GlassDisclosureButton ref={createRef<GlassDisclosureButtonElement>()} label="Details" onToggle={(e) => e.oldState} />
  </GlassAccordion>
);

// @ts-expect-error a disclosure group has no variant
export const disclosureVariant = <GlassDisclosureGroup variant="glass" />;

// @ts-expect-error a box has no href
export const boxHref = <GlassBox href="/x" />;

// @ts-expect-error a card has no label
export const cardLabel = <GlassCard label="x" />;

// @ts-expect-error an icon button look that does not exist
export const wrongIconButtonVariant = <GlassIconButton variant="blue" label="x" />;

// @ts-expect-error `icon` is icon data, not a name
export const wrongIcon = <GlassIconButton icon="settings" label="x" />;

// @ts-expect-error `pressed` is a boolean
export const wrongPressed = <GlassToggleButton pressed="yes" />;

// @ts-expect-error `value` is a number
export const wrongProgressValue = <GlassProgressBar value="half" />;

// S15: the collection takes its settings and labels as props and `onGlassReorder` as a cancelable custom event; the carousel takes `controls` and `snap`.
export const collection = (
  <GlassCollection
    ref={createRef<GlassCollectionElement>()}
    label="Photos"
    layout="grid"
    selection="multiple"
    reorderable
    moreButton="always"
    moveEarlierLabel="Earlier"
    name="photos"
    required
    onGlassReorder={(e) => e.preventDefault()}
    onChange={(e) => e.currentTarget.values}
  >
    <GlassCollectionItem value="a" selected>
      A
    </GlassCollectionItem>
    <GlassCollectionItem value="b" disabled>
      B
    </GlassCollectionItem>
  </GlassCollection>
);
export const carousel = (
  <GlassCarousel label="Featured" controls="always" snap="center" previousLabel="Back" nextLabel="Forward" slideLabel="{index} of {count}">
    <div>One</div>
  </GlassCarousel>
);

// @ts-expect-error a collection layout that does not exist
export const wrongCollectionLayout = <GlassCollection layout="masonry" />;

// @ts-expect-error a carousel snap that does not exist
export const wrongCarouselSnap = <GlassCarousel snap="end" />;

// @ts-expect-error a skeleton shape that does not exist
export const wrongSkeletonShape = <GlassSkeleton shape="triangle" />;

// @ts-expect-error the spinner ticks are internal, not a prop
export const internalTicks = <GlassSpinner ticks={3} />;

// @ts-expect-error a radio group has no `checked`
export const wrongGroupChecked = <GlassRadioGroup checked />;

// S24: the segmented control takes a value, a name and segments; its ref is the element class; a segment takes value, disabled and label.
export const segmentedControl = (
  <GlassSegmentedControl
    name="view"
    defaultValue="week"
    required
    controlSize="large"
    aria-label="View"
    onChange={(e) => e.currentTarget.value}
    onInput={() => {}}
    ref={(el: GlassSegmentedControlElement | null) => void el?.checkValidity()}
  >
    <GlassSegment value="day">Day</GlassSegment>
    <GlassSegment value="week" disabled>
      Week
    </GlassSegment>
    <GlassSegment label="Grid" />
  </GlassSegmentedControl>
);

// @ts-expect-error the value of a segmented control is a string
export const wrongSegmentedValue = <GlassSegmentedControl value={3} />;

// @ts-expect-error a segment is disabled by a boolean
export const wrongSegmentDisabled = <GlassSegment disabled="yes" />;

// S24: the rating takes a number of stars, a default value, read-only and clear; its ref is the element class.
export const rating = (
  <GlassRating
    name="score"
    max={7}
    defaultValue="3"
    readOnly
    clear="never"
    required
    aria-label="Rating"
    onChange={(e) => e.currentTarget.value}
    onInput={() => {}}
    ref={(el: GlassRatingElement | null) => void el?.checkValidity()}
  />
);

// S30: the colour controls take a hex value and their texts; the image well takes and gives a `File`.
export const colorAndImage = (
  <>
    <GlassColorPicker name="tint" view="spectrum" alpha defaultValue="#0088ff80" strings={{ grid: 'Raster', colorName: (hex) => hex }} onInput={(e) => e.currentTarget.value} />
    <GlassColorWell name="tint" value="#0088ff" strings={{ title: 'Farben' }} onChange={(e) => e.currentTarget.value} aria-label="Tint" />
    <GlassImageWell name="photo" src="/a.jpg" alt="Old" accept="image/png" fit="cover" required clearLabel="Remove" onChange={(e) => e.currentTarget.file?.size} aria-label="Photo" />
  </>
);

// @ts-expect-error there are three views
export const wrongPickerView = <GlassColorPicker view="wheel" />;

// @ts-expect-error a picture fits by `contain` or `cover`
export const wrongImageWellFit = <GlassImageWell fit="fill" />;

// @ts-expect-error the number of stars is a number
export const wrongRatingMax = <GlassRating max="five" />;

// @ts-expect-error clear is `auto` or `never`
export const wrongRatingClear = <GlassRating clear="always" />;

// @ts-expect-error a badge look that does not exist
export const wrongBadgeVariant = <GlassBadge variant="blue" />;

// S01: the group takes `spacing` (a number or null) and children, and its ref is the element class.
export const effectGroup = (
  <GlassEffectGroup spacing={16} ref={createRef<GlassEffectGroupElement>()}>
    <GlassButton variant="glass">Cut</GlassButton>
    <GlassButton variant="glass">Copy</GlassButton>
  </GlassEffectGroup>
);
export const effectGroupDefault = <GlassEffectGroup spacing={null} />;

// @ts-expect-error `spacing` is a number
export const wrongSpacing = <GlassEffectGroup spacing="wide" />;

// S06: the button group takes `orientation`, `spacing` and buttons; its ref is the element class.
export const buttonGroup = (
  <GlassButtonGroup ref={createRef<GlassButtonGroupElement>()} orientation="vertical" spacing={8} aria-label="Style">
    <GlassButton variant="glass">Bold</GlassButton>
    <GlassButton variant="glass">Italic</GlassButton>
  </GlassButtonGroup>
);

// @ts-expect-error `orientation` is horizontal or vertical
export const wrongOrientation = <GlassButtonGroup orientation="diagonal" />;

// @ts-expect-error `open` is a boolean
export const wrongOpen = <GlassDisclosureChevron open="yes" />;

// The scroll view and the separator (S04): the settings are typed, `onScroll` and `onScrollEnd` are React's own handlers.
const scrollRef = createRef<GlassScrollViewElement>();
const separatorRef = createRef<GlassSeparatorElement>();
export const layout = (
  <>
    <GlassScrollView
      ref={scrollRef}
      edgeEffect="none"
      edges="top leading"
      scrollbar="hidden"
      scrolling="ios"
      aria-label="Inbox"
      onScroll={(e) => e.currentTarget.scrollTop}
      onScrollEnd={(e) => e.currentTarget.scrollLeft}
    >
      <GlassSeparator ref={separatorRef} inset="leading" orientation="vertical" />
    </GlassScrollView>
  </>
);
export const scrollTop: number | undefined = scrollRef.current?.scrollTop;
export const separatorInset: 'none' | 'leading' | 'trailing' | 'both' | undefined = separatorRef.current?.inset;

// @ts-expect-error an edge effect that does not exist
export const wrongEdgeEffect = <GlassScrollView edgeEffect="blurry" />;

// @ts-expect-error a scrollbar that does not exist
export const wrongScrollbar = <GlassScrollView scrollbar="fat" />;

// @ts-expect-error an inset that does not exist
export const wrongInset = <GlassSeparator inset="middle" />;

// @ts-expect-error a separator has no edge effect
export const separatorEdges = <GlassSeparator edgeEffect="soft" />;

// The list, its sections and its rows (S13): `input` and `change` are React's own handlers, the style and the selection are typed.
const listRef = createRef<GlassListElement>();
export const lists = (
  <GlassList
    ref={listRef}
    variant="inset-grouped"
    selection="multiple"
    name="fruit"
    required
    aria-label="Fruit"
    selectedValues={['a']}
    onChange={(e) => e.currentTarget.selectedValues}
    onInput={() => {}}
  >
    <GlassListSection>
      <span slot="header">Fruit</span>
      <GlassListRow value="a" selected accessory="disclosure">
        Apple
        <span slot="subtitle">Red</span>
      </GlassListRow>
      <GlassListRow disabled accessory="detail" accessoryLabel="More">
        Banana
      </GlassListRow>
    </GlassListSection>
  </GlassList>
);
export const listVariant: 'automatic' | 'plain' | 'grouped' | 'inset-grouped' | undefined = listRef.current?.variant;

// @ts-expect-error a list style that does not exist
export const wrongListVariant = <GlassList variant="round" />;

// @ts-expect-error a selection that does not exist
export const wrongSelection = <GlassList selection="many" />;

// @ts-expect-error an accessory that does not exist
export const wrongAccessory = <GlassListRow accessory="arrow" />;

// @ts-expect-error `selected` is a boolean
export const wrongSelected = <GlassListRow selected="yes" />;

// @ts-expect-error a section has no selection
export const sectionSelection = <GlassListSection selection="single" />;

// Swipe actions and the form row (S14): the action is a native `click` of its button, then `glass-swipe-action`; `glass-swipe-toggle` reports `open`.
const swipeRef = createRef<GlassSwipeActionsElement>();
export const swipeActions = (
  <GlassList>
    <GlassListRow>
      Message
      <GlassSwipeActions
        ref={swipeRef}
        slot="swipe-actions"
        fullSwipe="trailing"
        open=""
        label="Actions"
        onGlassSwipeAction={(e) => {
          const edge: 'leading' | 'trailing' = e.detail.edge;
          const full: boolean = e.detail.fullSwipe;
          const action: HTMLElement = e.detail.action;
          return [edge, full, action];
        }}
        onGlassSwipeToggle={(e) => {
          const open: '' | 'leading' | 'trailing' = e.detail.open;
          const previous: '' | 'leading' | 'trailing' = e.detail.previous;
          return [open, previous];
        }}
      >
        <GlassButton slot="leading">Unread</GlassButton>
        <GlassButton slot="trailing" buttonRole="destructive" onClick={() => {}}>
          Delete
        </GlassButton>
      </GlassSwipeActions>
    </GlassListRow>
    <GlassFormRow invalid>
      <label slot="label">Name</label>
      <input name="name" required />
      <span slot="error">Enter your name.</span>
    </GlassFormRow>
  </GlassList>
);
export const swipeOpen: '' | 'leading' | 'trailing' | undefined = swipeRef.current?.open;

// @ts-expect-error an edge that does not exist
export const wrongSwipeOpen = <GlassSwipeActions open="top" />;

// @ts-expect-error a full swipe value that does not exist
export const wrongFullSwipe = <GlassSwipeActions fullSwipe="all" />;

// @ts-expect-error `invalid` is a boolean
export const wrongInvalid = <GlassFormRow invalid="yes" />;

// Digit entry and the keyboard accessory (S26): `length` is a number, `input` and `change` are React's own; the bar takes `htmlFor` and has no form props.
export const digitEntry = (
  <GlassDigitEntry
    name="code"
    length={4}
    secure
    required
    readOnly={false}
    autocomplete="off"
    defaultValue="12"
    aria-label="PIN"
    onChange={(e) => e.currentTarget.value}
    onInput={() => {}}
    ref={(el: GlassDigitEntryElement | null) => void el?.checkValidity()}
  />
);
export const keyboardAccessory = (
  <GlassKeyboardAccessory htmlFor="amount" label="Amount tools" glassLevel="thick" ref={(el: GlassKeyboardAccessoryElement | null) => el?.dismiss()}>
    <GlassButton slot="trailing">Done</GlassButton>
  </GlassKeyboardAccessory>
);

// @ts-expect-error the number of digits is a number
export const wrongDigitLength = <GlassDigitEntry length="six" />;

// @ts-expect-error the bar opens with the keyboard, not by a prop
export const openAccessory = <GlassKeyboardAccessory open />;

// The command palette (S31): rows are its children, `onClose` reads the command from the ref or the event.
export const commandPalette = (
  <GlassCommandPalette
    shortcut="mod+k"
    filter="none"
    emptyLabel="Nothing found"
    aria-label="Commands"
    onInput={(e) => (e.currentTarget as GlassCommandPaletteElement).query}
    onClose={() => {}}
    ref={(el: GlassCommandPaletteElement | null) => void el?.show()}
  >
    <GlassListRow value="new" keywords="create add">New</GlassListRow>
  </GlassCommandPalette>
);

// @ts-expect-error a filter that does not exist
export const wrongPaletteFilter = <GlassCommandPalette filter="fuzzy" />;

// The split view, its panes and the inspector (S36): numbers for the widths, `onToggle` gets a ToggleEvent, the refs are the element classes.
const splitRef = createRef<GlassSplitViewElement>();
const paneRef = createRef<GlassSplitPaneElement>();
const inspectorRef = createRef<GlassInspectorElement>();
export const splitViews = (
  <GlassSplitView ref={splitRef} compactPane="detail" platform="macos">
    <GlassSplitPane ref={paneRef} name="sidebar" label="Sidebar" width={280} minWidth={200} maxWidth={400} fixed>
      Sidebar
    </GlassSplitPane>
    <GlassSplitPane name="detail" label="Detail">
      Detail
    </GlassSplitPane>
    <GlassInspector ref={inspectorRef} open label="Details" onToggle={(e) => e.newState}>
      Details
    </GlassInspector>
  </GlassSplitView>
);
export const paneWidth: number | null | undefined = paneRef.current?.width;
export const compactPane: string | undefined = splitRef.current?.compactPane;

// @ts-expect-error the width is a number
export const wrongPaneWidth = <GlassSplitPane width="wide" />;

// @ts-expect-error the inspector has no compact pane
export const inspectorCompactPane = <GlassInspector compactPane="detail" />;

// The sidebar and its items (S37): numbers for the widths, `onToggle` gets a ToggleEvent, `onChange` and `onInput` are React's own, the
// drop-target helper is a property. The sidebar is not form-associated: no name and no value.
const sidebarRef = createRef<GlassSidebarElement>();
const sidebarItemRef = createRef<GlassSidebarItemElement>();
export const sidebars = (
  <GlassSidebar
    ref={sidebarRef}
    label="Mail"
    selection="single"
    width={280}
    minWidth={200}
    maxWidth={400}
    collapsed
    fixed
    controlSize="large"
    dragAndDrop={null}
    onToggle={(e) => e.newState}
    onChange={(e) => e.currentTarget.selection}
    onInput={() => {}}
  >
    <GlassSidebarItem ref={sidebarItemRef} value="inbox" selected dropTarget>
      Inbox
      <span slot="icon">*</span>
      <span slot="badge">3</span>
    </GlassSidebarItem>
    <GlassSidebarItem href="/sent" target="_blank" rel="noopener" disabled>
      Sent
    </GlassSidebarItem>
  </GlassSidebar>
);
export const sidebarWidth: number | null | undefined = sidebarRef.current?.width;
export const sidebarCollapsed: boolean | undefined = sidebarRef.current?.collapsed;
export const itemHref: string | undefined = sidebarItemRef.current?.href;

// @ts-expect-error the width is a number
export const wrongSidebarWidth = <GlassSidebar width="wide" />;

// @ts-expect-error a selection that does not exist
export const wrongSidebarSelection = <GlassSidebar selection="many" />;

// @ts-expect-error the sidebar is not form-associated: it has no name
export const sidebarName = <GlassSidebar name="mail" />;

// @ts-expect-error `drop-target` is a boolean
export const wrongDropTarget = <GlassSidebarItem dropTarget="yes" />;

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
const Foo = createWrapper<HTMLElement, FooProps>({ tag: 'x-foo', element: class extends HTMLElement { static tagName = 'x-foo'; }, displayName: 'Foo', properties: {}, attributes: {}, offWhenFalse: [], events: { onGlassFoo: 'glass-foo' }, value: null });

export const eventOk = <Foo onGlassFoo={(e) => e.detail.toFixed()} />;

// @ts-expect-error the handler is typed with the detail of the event
export const wrongEvent = <Foo onGlassFoo={(e: CustomEvent<string>) => e.detail} />;

// The events that do not bubble (invalid, toggle, load, media...) are called with the native DOM event: a ToggleEvent
// for toggle and beforetoggle, an Event for the others. Their Capture variants stay React's.
export const nativeEvents = (
  <GlassSwitch
    onInvalid={(e) => e.type}
    onToggle={(e) => e.newState}
    onBeforeToggle={(e) => e.oldState}
    onClose={(e: Event) => e.target}
    onLoad={(e) => e.target}
    onPlay={(e) => e.timeStamp}
    onInvalidCapture={(e) => e.currentTarget.checked}
    onScroll={(e) => e.currentTarget.scrollTop}
  />
);

// @ts-expect-error not a React synthetic event
export const syntheticInvalid = <GlassSwitch onInvalid={(e: FormEvent<GlassSwitchElement>) => e.nativeEvent} />;

// @ts-expect-error toggle is a ToggleEvent, its handler cannot ask for a MouseEvent
export const wrongToggle = <GlassSwitch onToggle={(e: MouseEvent) => e.clientX} />;

// @ts-expect-error an Event is not a ToggleEvent: the handler of a plain event cannot read newState
export const plainEvent = <GlassSwitch onLoad={(e) => e.newState} />;
