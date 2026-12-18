import { devWarn } from '../config/dev';

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';

/** Elements that survive cleaning (S02-a). Everything else is removed with its children. Names are case-sensitive. */
export const SVG_ALLOWED_ELEMENTS: readonly string[] = [
  'svg',
  'g',
  'path',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'rect',
  'defs',
  'use',
  'symbol',
  'linearGradient',
  'radialGradient',
  'stop',
  'clipPath',
  'mask',
  'pattern',
];

/** Attributes that survive cleaning: geometry and paint only (S02-a). Names are case-sensitive. */
export const SVG_ALLOWED_ATTRIBUTES: readonly string[] = [
  'viewBox',
  'preserveAspectRatio',
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'fx',
  'fy',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'width',
  'height',
  'points',
  'pathLength',
  'transform',
  'fill',
  'fill-rule',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-opacity',
  'opacity',
  'clip-rule',
  'clip-path',
  'mask',
  'id',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientUnits',
  'gradientTransform',
  'spreadMethod',
  'clipPathUnits',
  'maskUnits',
  'maskContentUnits',
  'patternUnits',
  'patternContentUnits',
  'patternTransform',
  'vector-effect',
  'display',
  'visibility',
  'href',
];

/**
 * Attributes that hold a paint or a reference. They get a strict allow rule ({@link isSafeReferenceValue}) because CSS
 * can fetch resources from many functions (`url()`, `image-set()`, `cross-fade()`, `image()`, ...).
 */
const REFERENCE_ATTRIBUTES: readonly string[] = [
  'fill',
  'stroke',
  'stop-color',
  'flood-color',
  'lighting-color',
  'clip-path',
  'mask',
  'filter',
  'marker-start',
  'marker-mid',
  'marker-end',
  'marker',
  'cursor',
];

/** One `url(#id)`, nothing else. */
const LOCAL_URL = /^url\(\s*(['"]?)#[^\s'"()\\]+\1\s*\)$/i;
/** A keyword: `none`, `currentColor`, a named colour. */
const KEYWORD = /^[a-z][a-z-]*$/i;
const HEX_COLOUR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
/** A colour function with plain arguments: no nested function, so no nested `url()` or `image-set()`. */
const COLOUR_FUNCTION = /^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(\s*[-+0-9a-z.%\s,/]*\)$/i;

/** Strict allow rule for paint and reference attributes: `none`, a plain colour or keyword, or exactly one `url(#id)`. */
function isSafeReferenceValue(name: string, value: string): boolean {
  const v = value.trim();
  if (LOCAL_URL.test(v)) return true;
  // References to other things never take a colour.
  if (name === 'clip-path' || name === 'mask' || name === 'filter' || name.startsWith('marker') || name === 'cursor') {
    return v === 'none';
  }
  return KEYWORD.test(v) || HEX_COLOUR.test(v) || COLOUR_FUNCTION.test(v);
}

/** Whether the value of a kept attribute is safe. Paint and reference attributes are allow-checked, the rest deny-checked. */
function isSafeValue(name: string, value: string): boolean {
  // Escapes could hide `url(` or `javascript:` from the checks below. No kept attribute needs one.
  if (value.includes('\\')) return false;
  // Whitespace and control characters inside the scheme are ignored by URL parsers, so they are ignored here too.
  // eslint-disable-next-line no-control-regex
  if (/javascript:/i.test(value.replace(/[\u0000- \u007f-\u009f]+/g, ''))) return false;
  if (REFERENCE_ATTRIBUTES.includes(name)) return isSafeReferenceValue(name, value);
  // No other kept attribute takes a function that fetches a resource.
  return !/(?:url|image|image-set|cross-fade|element|src|paint)\s*\(/i.test(value);
}

/** Whether an attribute is kept: allow-listed name (or `xlink:href`), and a safe value. `href` must be local (`#id`). */
function keepAttribute(attribute: Attr): boolean {
  const { namespaceURI, localName, value } = attribute;
  if (namespaceURI === XLINK_NS) {
    if (localName !== 'href') return false;
  } else if (namespaceURI !== null || !SVG_ALLOWED_ATTRIBUTES.includes(attribute.name)) {
    return false;
  }
  if (localName === 'href') return value.trim().startsWith('#') && isSafeValue('href', value);
  return isSafeValue(attribute.name, value);
}

/**
 * The most `<use>` elements one icon keeps; the rest are removed. No real icon reaches it. Together with the rule that a
 * `<use>` never sits inside an element with an `id`, a chain of `<use>` that references `<use>` cannot grow into a "use
 * bomb" (each level doubling the work), so the drawing stays cheap.
 */
export const SVG_MAX_USE_ELEMENTS = 32;

interface CleanState {
  uses: number;
}

/**
 * Cleans the children and attributes of one element in place. `referenceable` is true inside an element with an `id`
 * (something a `<use>` can point at): a `<use>` there is removed.
 */
function cleanElement(element: Element, state: CleanState, referenceable: boolean, isRoot: boolean): void {
  for (const attribute of [...element.attributes]) {
    if (!keepAttribute(attribute)) element.removeAttributeNode(attribute);
  }
  const inside = referenceable || (!isRoot && element.hasAttribute('id'));
  for (const child of [...element.childNodes]) {
    if (
      child.nodeType === 1 &&
      (child as Element).namespaceURI === SVG_NS &&
      SVG_ALLOWED_ELEMENTS.includes((child as Element).localName)
    ) {
      if ((child as Element).localName === 'use') {
        if (inside || state.uses >= SVG_MAX_USE_ELEMENTS) {
          child.remove();
          continue;
        }
        state.uses += 1;
      }
      cleanElement(child as Element, state, inside, false);
    } else {
      // Text, comments, processing instructions, other namespaces and every element not on the list, with its children.
      child.remove();
    }
  }
}

/**
 * Cleans an `<svg>` element in place with the allow-list of S02-a and returns it, or `undefined` when the root itself is
 * not an `<svg>` in the SVG namespace. Elements not on the list are removed with their children; attributes not on the
 * list are removed, and so are links that leave the document (`href` that does not start with `#`, `url()` that is not
 * `url(#...)`, `javascript:`). Pure: it touches only the given tree.
 */
export function sanitizeSvgElement(root: Element): Element | undefined {
  if (root.namespaceURI !== SVG_NS || root.localName !== 'svg') return undefined;
  cleanElement(root, { uses: 0 }, false, true);
  return root;
}

/** A plain positive length: `24`, `24.5` or `24px`. */
const PLAIN_LENGTH = /^\s*(\d+(?:\.\d+)?)(?:px)?\s*$/i;

/** Gives a drawing without `viewBox` one from its numeric `width` and `height`, so it scales with the box. */
function addViewBox(svg: Element): void {
  if (svg.hasAttribute('viewBox')) return;
  const width = PLAIN_LENGTH.exec(svg.getAttribute('width') ?? '')?.[1];
  const height = PLAIN_LENGTH.exec(svg.getAttribute('height') ?? '')?.[1];
  if (width && height && Number(width) > 0 && Number(height) > 0) svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
}

/** The root start tag has an `xmlns` attribute (a prefixed `xmlns:x` does not count). */
const ROOT_HAS_XMLNS = /^\s*(?:<[?!][^>]*>\s*)*<svg\b[^>]*?\sxmlns\s*=/i;

/**
 * Parses SVG markup as `image/svg+xml`, cleans it with {@link sanitizeSvgElement} and returns an `<svg>` element imported
 * into the current document, or `undefined` for anything that is not a single well-formed `<svg>` (also `null`, a number
 * or an empty string). It never uses `innerHTML`, so nothing runs while it works. A root `<svg>` without `xmlns` is
 * forgiven: when the strict XML parse gives no SVG root (the markup has no namespace, or is not well-formed XML, for
 * example an undeclared `xlink:` prefix or an unclosed `<path>`), it is parsed as `text/html` (an inert document), where
 * the HTML parser puts it in the SVG namespace, and cleaned the same way. A root with `xmlns` must be well-formed XML.
 * A drawing without `viewBox` gets one from a plain numeric `width` and `height`.
 */
export function parseSvgString(markup: unknown): SVGSVGElement | undefined {
  if (typeof markup !== 'string' || markup.trim() === '') return undefined;
  const parsed = new DOMParser().parseFromString(markup, 'image/svg+xml');
  const xmlRoot = parsed.documentElement;
  const xml = xmlRoot && parsed.getElementsByTagName('parsererror').length === 0 ? xmlRoot : undefined;
  let root: Element | null | undefined = xml;
  const forgiven = xml ? xml.localName === 'svg' && xml.namespaceURI === null : !ROOT_HAS_XMLNS.test(markup);
  if (forgiven) root = new DOMParser().parseFromString(markup, 'text/html').body?.firstElementChild;
  if (!root) {
    devWarn('The svg of <glass-svg-icon> is not well-formed SVG markup. The slotted svg is used.');
    return undefined;
  }
  const clean = sanitizeSvgElement(root);
  if (!clean) {
    devWarn('The svg of <glass-svg-icon> must have an <svg> root in the SVG namespace. The slotted svg is used.');
    return undefined;
  }
  addViewBox(clean);
  return document.importNode(clean, true) as SVGSVGElement;
}
