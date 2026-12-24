// The React wrappers on the server (G25): no DOM. Importing the package must not throw, and renderToString
// must give attributes React 19 can hydrate: primitives become attributes named as the wrapper chose them,
// objects and functions are dropped, no `onglass` junk.
// Needs `bun scripts/wrappers/build.ts --only react` first (postinstall and the package build do that).
import { expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { tablerHome } from '../../packages/core/src/icons/tabler';
import {
  GlassAccordion,
  GlassActionSheet,
  GlassActivityView,
  GlassBackdrop,
  GlassBadge,
  GlassBox,
  GlassButton,
  GlassCheckbox,
  GlassChip,
  GlassCard,
  GlassCarousel,
  GlassCollection,
  GlassCollectionItem,
  GlassColorPicker,
  GlassColorWell,
  GlassColumnView,
  GlassCommandPalette,
  GlassCountdownPicker,
  GlassDateWheelPicker,
  GlassPicker,
  GlassDigitEntry,
  GlassImageWell,
  GlassKeyboardAccessory,
  GlassDisclosureButton,
  GlassDisclosureChevron,
  GlassDisclosureGroup,
  GlassDisclosureTriangle,
  GlassEffectGroup,
  GlassFormRow,
  GlassHudPanel,
  GlassPanel,
  GlassInlineTip,
  GlassInspector,
  GlassList,
  GlassListRow,
  GlassListSection,
  GlassPopover,
  GlassPopoverTip,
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
  GlassSheet,
  GlassPageSheet,
  GlassFormSheet,
  GlassAlert,
  GlassFullScreenCover,
  GlassSkeleton,
  GlassSlider,
  GlassSpinner,
  GlassSplitPane,
  GlassSplitView,
  GlassStepper,
  GlassSurface,
  GlassSwipeActions,
  GlassSwitch,
  GlassTablerIcon,
  GlassToggleButton,
  GlassTooltip,
  GlassTree,
  GlassTreeItem,
} from '../../packages/react/src/index';

/** Opening tag text of the first element called `tag`, lower-cased like an HTML parser does with attribute names. */
function attrs(html: string, tag: string): Record<string, string> {
  const open = new RegExp(`<${tag}([^>]*)>`).exec(html);
  if (!open) throw new Error(`no <${tag}> in ${html}`);
  const out: Record<string, string> = {};
  for (const m of open[1]!.matchAll(/([^\s=]+)(?:="([^"]*)")?/g)) out[m[1]!.toLowerCase()] = m[2] ?? '';
  return out;
}

test('the wheel pickers (S27): attributes, slotted options, no handlers and no list', () => {
  const picker = renderToString(
    createElement(GlassPicker, { name: 'size', defaultValue: 'm', variant: 'glass', values: ['m'], onChange: () => {} }, createElement('option', { value: 'm' }, 'Medium')),
  );
  expect(attrs(picker, 'glass-picker')).toEqual({ name: 'size', value: 'm', variant: 'glass' });
  expect(picker).toContain('<option value="m">Medium</option>');
  const date = renderToString(createElement(GlassDateWheelPicker, { mode: 'date-time', min: '2026-01-01T00:00', minuteInterval: 5, defaultValue: '2026-12-24T17:30' }));
  expect(attrs(date, 'glass-date-wheel-picker')).toEqual({ mode: 'date-time', min: '2026-01-01t00:00'.toUpperCase(), 'minute-interval': '5', value: '2026-12-24T17:30' });
  expect(attrs(renderToString(createElement(GlassCountdownPicker, { max: '04:00' })), 'glass-countdown-picker')).toEqual({ max: '04:00' });
});

test('there is no DOM in this process', () => {
  expect(typeof document).toBe('undefined');
  expect(typeof window).toBe('undefined');
});

test('the server never registers an element (Lit gives the server a `customElements` shim, so a guard on it is not enough)', () => {
  expect(typeof customElements).toBe('object'); // the Lit shim, installed by importing core
  renderToString(createElement(GlassSpinner));
  expect(customElements.get('glass-spinner')).toBeUndefined();
});

test('importing the package does not throw and exports the wrappers', () => {
  for (const w of [GlassButton, GlassSheet, GlassSlider, GlassSpinner, GlassStepper, GlassSurface, GlassSwitch, GlassTablerIcon]) expect(typeof w).toBe('function');
  expect(GlassButton.displayName).toBe('GlassButton');
});

test('GlassButton: properties with an attribute are attributes, a slot child stays a child', () => {
  const html = renderToString(
    createElement(
      GlassButton,
      { variant: 'glass', controlSize: 'small', colorScheme: 'dark', form: 'f1', gestures: true, disabled: false, 'aria-label': 'Go' },
      createElement(GlassTablerIcon, { slot: 'icon', icon: tablerHome }),
      'Save',
    ),
  );
  const a = attrs(html, 'glass-button');
  expect(a.variant).toBe('glass');
  expect(a['control-size']).toBe('small');
  expect(a['color-scheme']).toBe('dark');
  expect(a.gestures).toBe('');
  expect(a.form).toBe('f1');
  expect(a['aria-label']).toBe('Go');
  expect('disabled' in a).toBe(false);
  // the clash key is upper case in the string, an HTML parser lower-cases it
  expect(html).toContain('FORM="f1"');
  expect(html).toMatch(/<glass-tabler-icon slot="icon"><\/glass-tabler-icon>Save<\/glass-button>/);
  expect(html).not.toContain('icon="');
  expect(html).not.toContain('onglass');
  expect(html).not.toContain('[object');
});

test('GlassButton: gestures is an attribute-only boolean that is on by default: false prints "off", true prints "", unset prints nothing', () => {
  expect(attrs(renderToString(createElement(GlassButton, { gestures: false })), 'glass-button').gestures).toBe('off');
  expect(attrs(renderToString(createElement(GlassButton, { gestures: true })), 'glass-button').gestures).toBe('');
  expect('gestures' in attrs(renderToString(createElement(GlassButton)), 'glass-button')).toBe(false);
});

test('GlassSlider: defaultValue is the value attribute, min, max and step are attributes', () => {
  const html = renderToString(createElement(GlassSlider, { defaultValue: '4', min: '0', max: '10', step: 'any', name: 'v' }));
  expect(attrs(html, 'glass-slider')).toEqual({ value: '4', min: '0', max: '10', step: 'any', name: 'v' });
});

test('GlassStepper: defaultValue is the value attribute, min, max, step and the autorepeat switch are attributes', () => {
  const html = renderToString(createElement(GlassStepper, { defaultValue: '4', min: '0', max: '10', step: '2', name: 'q', noAutorepeat: true }));
  expect(attrs(html, 'glass-stepper')).toEqual({ value: '4', min: '0', max: '10', step: '2', name: 'q', 'no-autorepeat': '' });
});

test('GlassSwitch: defaultChecked is the checked attribute, controlled checked prints the same', () => {
  const uncontrolled = renderToString(createElement(GlassSwitch, { defaultChecked: true, name: 'n' }));
  expect(attrs(uncontrolled, 'glass-switch')).toEqual({ checked: '', name: 'n' });
  expect(uncontrolled).toContain('CHECKED=""');
  const off = renderToString(createElement(GlassSwitch, { defaultChecked: false }));
  expect(attrs(off, 'glass-switch')).toEqual({});
  const controlled = renderToString(createElement(GlassSwitch, { checked: true, onChange: () => {} }));
  expect(attrs(controlled, 'glass-switch')).toEqual({ checked: '' });
  expect(controlled).not.toContain('CHECKED');
  const value = renderToString(createElement(GlassSwitch, { defaultValue: 'on' }));
  expect(attrs(value, 'glass-switch')).toEqual({ value: 'on' });
});

test('GlassSheet: primitives become attributes (closedby is lower case), the detent event handler is not printed, the server registers nothing', () => {
  const html = renderToString(
    createElement(GlassSheet, { detent: 'medium', grabber: 'visible', grabberLabel: 'Resize sheet', closedBy: 'none', open: true, 'aria-label': 'Sheet', onGlassDetentChange: () => {} }, 'Content'),
  );
  const a = attrs(html, 'glass-sheet');
  expect(a.detent).toBe('medium');
  expect(a.grabber).toBe('visible');
  expect(a['grabber-label']).toBe('Resize sheet');
  expect(a.closedby).toBe('none');
  expect(a.open).toBe('');
  expect(a['aria-label']).toBe('Sheet');
  expect(html).not.toContain('onglass');
  expect(html).not.toContain('[object');
  expect(customElements.get('glass-sheet')).toBeUndefined();
});

test('GlassPageSheet and GlassFormSheet: primitives become attributes, the detent event handler is not printed, the server registers nothing', () => {
  expect(typeof GlassPageSheet).toBe('function');
  expect(typeof GlassFormSheet).toBe('function');
  for (const [wrapper, tag] of [
    [GlassPageSheet, 'glass-page-sheet'],
    [GlassFormSheet, 'glass-form-sheet'],
  ] as const) {
    const html = renderToString(createElement(wrapper, { detent: 'medium', grabberLabel: 'Resize sheet', closedBy: 'none', open: true, 'aria-label': 'Sheet', onGlassDetentChange: () => {} }, 'Content'));
    const a = attrs(html, tag);
    expect(a.detent).toBe('medium');
    expect(a['grabber-label']).toBe('Resize sheet');
    expect(a.closedby).toBe('none');
    expect(a.open).toBe('');
    expect(a['aria-label']).toBe('Sheet');
    expect(html).not.toContain('onglass');
    expect(html).not.toContain('[object');
    expect(customElements.get(tag)).toBeUndefined();
  }
});

test('GlassAlert: heading, message and button-layout become attributes, the server registers nothing', () => {
  const html = renderToString(
    createElement(GlassAlert, { heading: 'Delete?', message: 'No undo.', buttonLayout: 'vertical', closedBy: 'any', open: true }, 'Buttons'),
  );
  const a = attrs(html, 'glass-alert');
  expect(a.heading).toBe('Delete?');
  expect(a.message).toBe('No undo.');
  expect(a['button-layout']).toBe('vertical');
  expect(a.closedby).toBe('any');
  expect(a.open).toBe('');
  expect(html).not.toContain('[object');
  expect(customElements.get('glass-alert')).toBeUndefined();
});

test('GlassFullScreenCover: closedby and open become attributes, the server registers nothing', () => {
  const html = renderToString(createElement(GlassFullScreenCover, { closedBy: 'none', open: true, 'aria-label': 'Camera' }, 'Content'));
  const a = attrs(html, 'glass-full-screen-cover');
  expect(a.closedby).toBe('none');
  expect(a.open).toBe('');
  expect(a['aria-label']).toBe('Camera');
  expect(html).not.toContain('[object');
  expect(customElements.get('glass-full-screen-cover')).toBeUndefined();
});

test('GlassActionSheet and GlassActivityView: primitives become attributes, files and source are dropped, the server registers nothing', () => {
  const sheet = renderToString(createElement(GlassActionSheet, { heading: 'Keep?', presentation: 'popover', cancelLabel: 'Stop' }, 'Buttons'));
  expect(attrs(sheet, 'glass-action-sheet')).toMatchObject({ heading: 'Keep?', presentation: 'popover', 'cancel-label': 'Stop' });
  const view = renderToString(createElement(GlassActivityView, { heading: 'Trip', url: '/trip', exclude: 'mail', files: [], share: 'apple' }));
  const a = attrs(view, 'glass-activity-view');
  expect(a).toMatchObject({ heading: 'Trip', url: '/trip', exclude: 'mail', share: 'apple' });
  expect('files' in a).toBe(false);
  expect(customElements.get('glass-action-sheet')).toBeUndefined();
  expect(customElements.get('glass-activity-view')).toBeUndefined();
});

test('GlassPanel and GlassHudPanel: place, size and labels become attributes, the server registers nothing', () => {
  const panel = renderToString(createElement(GlassPanel, { heading: 'Fonts', x: 40, y: 20, minWidth: 200, noResize: true, closeLabel: 'Sluit' }, 'Text'));
  expect(attrs(panel, 'glass-panel')).toMatchObject({ heading: 'Fonts', x: '40', y: '20', 'min-width': '200', 'no-resize': '', 'close-label': 'Sluit' });
  const hud = renderToString(createElement(GlassHudPanel, { heading: 'Adjust', width: 300, glassLevel: 'thin' }));
  expect(attrs(hud, 'glass-hud-panel')).toMatchObject({ heading: 'Adjust', width: '300', 'glass-level': 'thin' });
  expect(customElements.get('glass-panel')).toBeUndefined();
  expect(customElements.get('glass-hud-panel')).toBeUndefined();
});

test('GlassSurface: an object property is dropped from the HTML, primitives stay', () => {
  const under = { nodeType: 1 };
  const html = renderToString(createElement(GlassSurface, { radius: 'capsule', pressOrigin: { x: 1, y: 2 }, under: under as never, pressed: true }));
  expect(attrs(html, 'glass-surface')).toEqual({ radius: 'capsule', pressed: '' });
  expect(html).not.toContain('[object');
  expect(html).not.toContain('pressorigin');
});

test('GlassBackdrop: an object value of a property that has an attribute (gradient) is not printed as "[object Object]"', () => {
  const gradient = { type: 'linear', angle: 135, stops: [[0, 'red'], [1, 'blue']] } as const;
  const html = renderToString(createElement(GlassBackdrop, { gradient: gradient as never }));
  expect(html).not.toContain('[object');
  expect(attrs(html, 'glass-backdrop')).toEqual({});
});

test('GlassTablerIcon: the icon object is not in the HTML', () => {
  const html = renderToString(createElement(GlassTablerIcon, { icon: tablerHome, textStyle: 'body' }));
  expect(attrs(html, 'glass-tabler-icon')).toEqual({ 'text-style': 'body' });
});

test('S05: GlassBadge prints its number and look as attributes and keeps its child; the disclosure glyphs print open', () => {
  const badge = renderToString(
    createElement(GlassBadge, { count: 3, max: 9, variant: 'plain', size: 'small', label: '3 new' }, createElement(GlassTablerIcon, { icon: tablerHome })),
  );
  expect(attrs(badge, 'glass-badge')).toEqual({ count: '3', max: '9', variant: 'plain', size: 'small', label: '3 new' });
  expect(badge).toContain('<glass-tabler-icon></glass-tabler-icon></glass-badge>');
  expect(attrs(renderToString(createElement(GlassDisclosureTriangle, { open: true })), 'glass-disclosure-triangle')).toEqual({ open: '' });
  expect(attrs(renderToString(createElement(GlassDisclosureChevron, { open: false })), 'glass-disclosure-chevron')).toEqual({});
  expect(customElements.get('glass-badge')).toBeUndefined();
});

test('GlassScrollView and GlassSeparator (S04): the plain tag, its attributes and the light children; no tabindex, no handlers', () => {
  const html = renderToString(
    createElement(
      GlassScrollView,
      { edgeEffect: 'hard', edges: 'top leading', scrollbar: 'hidden', 'aria-label': 'Inbox', onScroll: () => {}, onScrollEnd: () => {} },
      createElement('p', null, 'Row 1'),
      createElement(GlassSeparator, { inset: 'leading', orientation: 'vertical' }),
    ),
  );
  const view = attrs(html, 'glass-scroll-view');
  expect(view).toEqual({ 'edge-effect': 'hard', edges: 'top leading', scrollbar: 'hidden', 'aria-label': 'Inbox' });
  // The element adds `tabindex` after it measured, on the client: the server markup never has it.
  expect('tabindex' in view).toBe(false);
  expect(html).toContain('<p>Row 1</p>');
  expect(attrs(html, 'glass-separator')).toEqual({ inset: 'leading', orientation: 'vertical' });
  expect(html).toMatch(/^<glass-scroll-view [^>]*>.*<\/glass-scroll-view>$/);
  expect(html).not.toContain('onscroll');
  expect(html).not.toContain('[object');
  // The defaults print nothing.
  expect(renderToString(createElement(GlassScrollView))).toBe('<glass-scroll-view></glass-scroll-view>');
  expect(renderToString(createElement(GlassSeparator))).toBe('<glass-separator></glass-separator>');
});

test('S18: GlassBox and GlassCard print their attributes and keep the light children; the defaults print nothing', () => {
  const box = renderToString(createElement(GlassBox, { label: 'Account', 'aria-label': 'Account' }, createElement('span', { slot: 'label' }, 'Title'), createElement('p', null, 'Body')));
  expect(attrs(box, 'glass-box')).toEqual({ label: 'Account', 'aria-label': 'Account' });
  expect(box).toContain('<span slot="label">Title</span><p>Body</p>');
  const card = renderToString(createElement(GlassCard, { href: '/plans/pro', target: '_blank', rel: 'noopener', onClick: () => {} }, 'Pro'));
  expect(attrs(card, 'glass-card')).toEqual({ href: '/plans/pro', target: '_blank', rel: 'noopener' });
  expect(card).not.toContain('onclick');
  expect(renderToString(createElement(GlassBox))).toBe('<glass-box></glass-box>');
  expect(renderToString(createElement(GlassCard))).toBe('<glass-card></glass-card>');
  expect(customElements.get('glass-box')).toBeUndefined();
});

test('S18: the disclosure tags print open, name and label and keep the light children; the defaults print nothing', () => {
  const group = renderToString(createElement(GlassDisclosureGroup, { label: 'More', open: true, name: 'n' }, 'Body'));
  expect(attrs(group, 'glass-disclosure-group')).toEqual({ label: 'More', open: '', name: 'n' });
  expect(group).toContain('>Body</glass-disclosure-group>');
  const button = renderToString(createElement(GlassDisclosureButton, { label: 'Details', onToggle: () => {} }, 'Body'));
  expect(attrs(button, 'glass-disclosure-button')).toEqual({ label: 'Details' });
  const accordion = renderToString(createElement(GlassAccordion, null, createElement(GlassDisclosureGroup, { label: 'One' })));
  expect(accordion).toBe('<glass-accordion><glass-disclosure-group label="One"></glass-disclosure-group></glass-accordion>');
  expect(renderToString(createElement(GlassDisclosureGroup))).toBe('<glass-disclosure-group></glass-disclosure-group>');
  expect(customElements.get('glass-disclosure-group')).toBeUndefined();
});

test('S01: GlassEffectGroup prints spacing as an attribute and keeps its children', () => {
  const group = renderToString(createElement(GlassEffectGroup, { spacing: 24 }, createElement(GlassButton, { variant: 'glass' }, 'Cut')));
  expect(attrs(group, 'glass-effect-group')).toEqual({ spacing: '24' });
  expect(group).toContain('<glass-button variant="glass">Cut</glass-button></glass-effect-group>');
  expect(renderToString(createElement(GlassEffectGroup, { spacing: null }))).toBe('<glass-effect-group></glass-effect-group>');
  expect(customElements.get('glass-effect-group')).toBeUndefined();
});

test('S07: the toggle components print their defaults as attributes and no function', () => {
  const toggle = renderToString(createElement(GlassToggleButton, { defaultPressed: true, name: 'bold', variant: 'glass' }, 'Bold'));
  expect(attrs(toggle, 'glass-toggle-button')).toEqual({ pressed: '', name: 'bold', variant: 'glass' });
  const chip = renderToString(createElement(GlassChip, { selectable: true, removable: true, defaultSelected: true, removeLabel: 'Remove', onGlassRemove: () => {} }, 'Swift'));
  expect(attrs(chip, 'glass-chip')).toEqual({ selectable: '', removable: '', selected: '', 'remove-label': 'Remove' });
  const checkbox = renderToString(createElement(GlassCheckbox, { defaultChecked: true, indeterminate: true, name: 'agree' }, 'Agree'));
  expect(attrs(checkbox, 'glass-checkbox')).toEqual({ checked: '', indeterminate: '', name: 'agree' });
  const group = renderToString(
    createElement(GlassRadioGroup, { name: 'size', label: 'Size', orientation: 'horizontal' }, createElement(GlassRadio, { value: 'a', defaultChecked: true }, 'A')),
  );
  expect(attrs(group, 'glass-radio-group')).toEqual({ name: 'size', label: 'Size', orientation: 'horizontal' });
  // The tag name is a prefix of glass-radio-group, so the radio is read from the part after the group's opening tag.
  expect(attrs(group.slice(group.indexOf('>') + 1), 'glass-radio')).toEqual({ value: 'a', checked: '' });
  expect(group).toContain('>A</glass-radio></glass-radio-group>');
  expect(customElements.get('glass-chip')).toBeUndefined();
});

test('GlassSegmentedControl and GlassSegment (S24): the attributes, the slotted segments; handlers are dropped', () => {
  const html = renderToString(
    createElement(
      GlassSegmentedControl,
      { name: 'view', defaultValue: 'week', required: true, controlSize: 'large', 'aria-label': 'View', onChange: () => {} },
      createElement(GlassSegment, { value: 'day' }, 'Day'),
      createElement(GlassSegment, { value: 'week', disabled: true }, 'Week'),
      createElement(GlassSegment, { label: 'Grid' }, 'G'),
    ),
  );
  expect(attrs(html, 'glass-segmented-control')).toEqual({ name: 'view', value: 'week', required: '', 'control-size': 'large', 'aria-label': 'View' });
  const inner = html.slice(html.indexOf('>') + 1);
  expect(attrs(inner, 'glass-segment')).toEqual({ value: 'day' });
  expect(inner).toContain('<glass-segment value="week" disabled="">Week</glass-segment>');
  expect(inner).toContain('<glass-segment label="Grid">G</glass-segment>');
  expect(html.endsWith('</glass-segment></glass-segmented-control>')).toBe(true);
  expect(html).not.toContain('onchange');
});

test('S30: the colour controls and the image well print their props as attributes; texts and handlers are dropped', () => {
  const picker = renderToString(createElement(GlassColorPicker, { name: 'tint', view: 'sliders', alpha: true, hexField: 'sliders', defaultValue: '#0088ff80', strings: { grid: 'Raster' }, onInput: () => {} }));
  expect(attrs(picker, 'glass-color-picker')).toEqual({ name: 'tint', view: 'sliders', alpha: '', 'hex-field': 'sliders', value: '#0088ff80' });
  const well = renderToString(createElement(GlassColorWell, { name: 'tint', defaultValue: '#0088ff', 'aria-label': 'Tint', onChange: () => {} }));
  expect(attrs(well, 'glass-color-well')).toEqual({ name: 'tint', value: '#0088ff', 'aria-label': 'Tint' });
  const image = renderToString(createElement(GlassImageWell, { name: 'photo', src: '/a.jpg', alt: 'Old', accept: 'image/png', fit: 'cover', required: true, clearLabel: 'Remove' }));
  expect(attrs(image, 'glass-image-well')).toEqual({ name: 'photo', src: '/a.jpg', alt: 'Old', accept: 'image/png', fit: 'cover', required: '', 'clear-label': 'Remove' });
  expect(customElements.get('glass-color-well')).toBeUndefined();
});

test('GlassRating (S24): the attributes as the wrapper names them, no handler, no children', () => {
  const html = renderToString(
    createElement(GlassRating, { name: 'score', max: 7, defaultValue: '3', readOnly: true, clear: 'never', required: true, 'aria-label': 'Rating', onChange: () => {} }),
  );
  expect(attrs(html, 'glass-rating')).toEqual({ name: 'score', max: '7', value: '3', readonly: '', clear: 'never', required: '', 'aria-label': 'Rating' });
  expect(html.endsWith('></glass-rating>')).toBe(true);
  expect(html).not.toContain('onchange');
  expect(renderToString(createElement(GlassRating))).toBe('<glass-rating></glass-rating>');
  expect(customElements.get('glass-rating')).toBeUndefined();
});

test('GlassList, GlassListSection and GlassListRow (S13): the plain tags, their attributes, the slotted children; arrays and handlers are dropped', () => {
  const html = renderToString(
    createElement(
      GlassList,
      { variant: 'inset-grouped', selection: 'multiple', name: 'fruit', required: true, selectedValues: ['a'], 'aria-label': 'Fruit', onChange: () => {}, onInput: () => {} },
      createElement(
        GlassListSection,
        null,
        createElement('span', { slot: 'header' }, 'Fruit'),
        createElement(GlassListRow, { value: 'a', selected: true, accessory: 'disclosure', accessoryLabel: 'More' }, 'Apple', createElement('span', { slot: 'subtitle' }, 'Red')),
        createElement(GlassListRow, { disabled: true }, 'Banana'),
      ),
    ),
  );
  expect(attrs(html, 'glass-list')).toEqual({ variant: 'inset-grouped', selection: 'multiple', name: 'fruit', required: '', 'aria-label': 'Fruit' });
  expect(attrs(html, 'glass-list-row')).toEqual({ value: 'a', selected: '', accessory: 'disclosure', 'accessory-label': 'More' });
  expect(html).toContain('<span slot="header">Fruit</span>');
  expect(html).toContain('<glass-list-row disabled="">Banana</glass-list-row>');
  expect(html).not.toContain('onchange');
  expect(html).not.toContain('[object');
  expect(renderToString(createElement(GlassList))).toBe('<glass-list></glass-list>');
  expect(renderToString(createElement(GlassListSection))).toBe('<glass-list-section></glass-list-section>');
  expect(customElements.get('glass-list')).toBeUndefined();
});

test('S09 tags: attributes are kebab names, handlers and the native toggle events are not in the HTML', () => {
  const popover = renderToString(
    createElement(GlassPopover, { placement: 'top', closeLabel: 'Done', sheetDismiss: 'close', onToggle: () => {}, onBeforeToggle: () => {} }),
  );
  expect(attrs(popover, 'glass-popover')).toEqual({ placement: 'top', 'close-label': 'Done', 'sheet-dismiss': 'close', popover: 'auto' });
  expect(attrs(renderToString(createElement(GlassTooltip, { htmlFor: 'b', placement: 'bottom' })), 'glass-tooltip')).toEqual({
    for: 'b',
    placement: 'bottom',
    popover: 'hint',
  });
  expect(attrs(renderToString(createElement(GlassPopoverTip, { placement: 'end' })), 'glass-popover-tip')).toEqual({ placement: 'end', popover: 'auto' });
  expect(renderToString(createElement(GlassInlineTip, { closeLabel: 'Dismiss' }))).toContain('<glass-inline-tip');
});

test('S09: the popover, tooltip and popover tip print the `popover` attribute, so the page hides their text before the upgrade; the inline tip stays visible', () => {
  // Without it the content of a popover is plain visible text until the element is upgraded (a flash on a server rendered page).
  const popover = renderToString(createElement(GlassPopover, null, 'Hidden until opened'));
  expect(attrs(popover, 'glass-popover').popover).toBe('auto');
  expect(attrs(renderToString(createElement(GlassPopoverTip)), 'glass-popover-tip').popover).toBe('auto');
  expect(attrs(renderToString(createElement(GlassTooltip, { htmlFor: 'b' })), 'glass-tooltip').popover).toBe('hint');
  // The app's own value wins.
  expect(attrs(renderToString(createElement(GlassPopover, { popover: 'manual' })), 'glass-popover').popover).toBe('manual');
  // An inline tip is content in the page flow: no `popover`, so it stays visible.
  expect('popover' in attrs(renderToString(createElement(GlassInlineTip, null, 'Visible')), 'glass-inline-tip')).toBe(false);
});

test('S15: the collection and carousel print their props as attributes and no function', () => {
  const collection = renderToString(
    createElement(
      GlassCollection,
      { label: 'Photos', layout: 'row', selection: 'multiple', reorderable: true, moreButton: 'always', moveEarlierLabel: 'Earlier', onGlassReorder: () => {} },
      createElement(GlassCollectionItem, { value: 'a', selected: true }, 'A'),
    ),
  );
  expect(attrs(collection, 'glass-collection')).toEqual({
    label: 'Photos',
    layout: 'row',
    selection: 'multiple',
    reorderable: '',
    'more-button': 'always',
    'move-earlier-label': 'Earlier',
  });
  expect(attrs(collection, 'glass-collection-item')).toEqual({ value: 'a', selected: '' });
  const carousel = renderToString(createElement(GlassCarousel, { label: 'Featured', controls: 'always', snap: 'center', previousLabel: 'Back' }, createElement('div', null, 'One')));
  expect(attrs(carousel, 'glass-carousel')).toEqual({ label: 'Featured', controls: 'always', snap: 'center', 'previous-label': 'Back' });
  expect(carousel).toContain('<div>One</div>');
  expect(customElements.get('glass-collection')).toBeUndefined();
});

test('S17: the tree, its items and the column view print their props as attributes; items and handlers are dropped', () => {
  const tree = renderToString(
    createElement(
      GlassTree,
      { selection: 'single', name: 'file', 'aria-label': 'Files', onChange: () => {} },
      createElement(GlassTreeItem, { value: 'docs', expanded: true }, 'Docs', createElement(GlassTreeItem, { value: 'notes' }, 'Notes')),
    ),
  );
  expect(attrs(tree, 'glass-tree')).toEqual({ selection: 'single', name: 'file', 'aria-label': 'Files' });
  expect(attrs(tree, 'glass-tree-item')).toEqual({ value: 'docs', expanded: '' });
  expect(tree).toContain('<glass-tree-item value="notes">Notes</glass-tree-item>');
  const columns = renderToString(createElement(GlassColumnView, { label: 'Files', items: [{ id: 'a', label: 'A' }], selection: 'multiple', columnWidth: 180, fixed: true, opensLabel: 'Opens' }));
  expect(attrs(columns, 'glass-column-view')).toEqual({ label: 'Files', selection: 'multiple', 'column-width': '180', fixed: '', 'opens-label': 'Opens' });
  expect(customElements.get('glass-tree')).toBeUndefined();
});

test('S26: the digit entry and the keyboard accessory print their props as attributes and no function', () => {
  const entry = renderToString(createElement(GlassDigitEntry, { name: 'pin', length: 4, secure: true, required: true, defaultValue: '12', 'aria-label': 'PIN', onChange: () => {} }));
  expect(attrs(entry, 'glass-digit-entry')).toEqual({ name: 'pin', length: '4', secure: '', required: '', value: '12', 'aria-label': 'PIN' });
  const bar = renderToString(createElement(GlassKeyboardAccessory, { htmlFor: 'pin', label: 'PIN tools' }, 'x'));
  expect(attrs(bar, 'glass-keyboard-accessory')).toEqual({ for: 'pin', label: 'PIN tools' });
  expect(customElements.get('glass-digit-entry')).toBeUndefined();
});

test('S41: the progress components print their props as attributes and no function', () => {
  const bar = renderToString(createElement(GlassProgressBar, { value: 0.5, max: 2, label: 'Upload', valueText: 'half', controlSize: 'small' }));
  expect(attrs(bar, 'glass-progress-bar')).toEqual({ value: '0.5', max: '2', label: 'Upload', 'value-text': 'half', 'control-size': 'small' });
  const circle = renderToString(createElement(GlassProgressCircle, { label: 'Loading', controlSize: 'large' }));
  expect(attrs(circle, 'glass-progress-circle')).toEqual({ label: 'Loading', 'control-size': 'large' });
  const skeleton = renderToString(createElement(GlassSkeleton, { loading: true, shape: 'rect', lines: 3 }, 'Text'));
  expect(attrs(skeleton, 'glass-skeleton')).toEqual({ loading: '', shape: 'rect', lines: '3' });
  expect(skeleton).toContain('>Text</glass-skeleton>');
  const refresh = renderToString(createElement(GlassRefreshControl, { refreshing: true, disabled: true, onGlassRefresh: () => {} }, createElement(GlassScrollView)));
  expect(attrs(refresh, 'glass-refresh-control')).toEqual({ refreshing: '', disabled: '' });
  expect(customElements.get('glass-refresh-control')).toBeUndefined();
});

test('GlassSplitView, GlassSplitPane and GlassInspector (S36): the plain tags, their attributes, the slotted children; handlers are dropped', () => {
  const html = renderToString(
    createElement(
      GlassSplitView,
      { compactPane: 'detail' },
      createElement(GlassSplitPane, { name: 'sidebar', label: 'Sidebar', width: 280, minWidth: 200, maxWidth: 400, fixed: true }, 'Sidebar'),
      createElement(GlassSplitPane, { name: 'detail', label: 'Detail' }, 'Detail'),
      createElement(GlassInspector, { open: true, label: 'Details', onToggle: () => {} }, 'Details'),
    ),
  );
  expect(attrs(html, 'glass-split-view')).toEqual({ 'compact-pane': 'detail' });
  expect(attrs(html, 'glass-split-pane')).toEqual({ name: 'sidebar', label: 'Sidebar', width: '280', 'min-width': '200', 'max-width': '400', fixed: '' });
  expect(attrs(html, 'glass-inspector')).toEqual({ open: '', label: 'Details' });
  expect(html).toContain('>Details</glass-inspector>');
  expect(html).not.toContain('ontoggle');
  expect(renderToString(createElement(GlassSplitView))).toBe('<glass-split-view></glass-split-view>');
  expect(renderToString(createElement(GlassInspector))).toBe('<glass-inspector></glass-inspector>');
  expect(customElements.get('glass-split-view')).toBeUndefined();
});

test('GlassSwipeActions and GlassFormRow (S14): the plain tags, their attributes, the slotted children', () => {
  const html = renderToString(
    createElement(
      GlassList,
      null,
      createElement(
        GlassListRow,
        null,
        'Message',
        createElement(GlassSwipeActions, { slot: 'swipe-actions', fullSwipe: 'trailing', open: 'trailing', label: 'Actions' }, createElement(GlassButton, { slot: 'trailing', buttonRole: 'destructive' }, 'Delete')),
      ),
      createElement(GlassFormRow, { invalid: true }, createElement('label', { slot: 'label' }, 'Name'), createElement('input', { name: 'name' }), createElement('span', { slot: 'error' }, 'Enter your name.')),
    ),
  );
  expect(attrs(html, 'glass-swipe-actions')).toEqual({ slot: 'swipe-actions', 'full-swipe': 'trailing', open: 'trailing', label: 'Actions' });
  expect(attrs(html, 'glass-form-row')).toEqual({ invalid: '' });
  expect(html).toContain('<label slot="label">Name</label>');
  expect(html).not.toContain('[object');
  expect(renderToString(createElement(GlassSwipeActions))).toBe('<glass-swipe-actions></glass-swipe-actions>');
  expect(renderToString(createElement(GlassFormRow))).toBe('<glass-form-row></glass-form-row>');
  expect(customElements.get('glass-swipe-actions')).toBeUndefined();
});

test('GlassCommandPalette: the texts, the shortcut and the keywords of a command become attributes, the server registers nothing', () => {
  const html = renderToString(
    createElement(GlassCommandPalette, { shortcut: 'mod+k', emptyLabel: 'Nothing', 'aria-label': 'Commands' }, createElement(GlassListRow, { value: 'new', keywords: 'create' }, 'New')),
  );
  expect(attrs(html, 'glass-command-palette')).toEqual({ shortcut: 'mod+k', 'empty-label': 'Nothing', 'aria-label': 'Commands' });
  expect(attrs(html, 'glass-list-row')).toEqual({ value: 'new', keywords: 'create' });
  expect(customElements.get('glass-command-palette')).toBeUndefined();
});

test('function props (events) are not in the HTML', () => {
  const html = renderToString(createElement(GlassSwitch, { onClick: () => {}, onChange: () => {}, onInput: () => {} }));
  expect(html).toBe('<glass-switch></glass-switch>');
});
