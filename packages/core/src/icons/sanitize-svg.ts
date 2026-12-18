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

/** Whether the value of a kept attribute is safe: no `javascript:`, no `url()` that leaves the document. */
function isSafeValue(value: string): boolean {
  // Escapes could hide `url(` or `javascript:` from the checks below. No kept attribute needs one.
  if (value.includes('\\')) return false;
  // Whitespace and control characters inside the scheme are ignored by URL parsers, so they are ignored here too.
  // eslint-disable-next-line no-control-regex
  if (/javascript:/i.test(value.replace(/[\u0000- \u007f-\u009f]+/g, ''))) return false;
  const calls = value.match(/url\(/gi)?.length ?? 0;
  if (calls === 0) return true;
  const local = value.match(/url\(\s*(['"]?)\s*#[^)]*\)/gi)?.length ?? 0;
  return calls === local;
}

/** Whether an attribute is kept: allow-listed name (or `xlink:href`), and a safe value. `href` must be local (`#id`). */
function keepAttribute(attribute: Attr): boolean {
  const { namespaceURI, localName, value } = attribute;
  if (namespaceURI === XLINK_NS) {
    if (localName !== 'href') return false;
  } else if (namespaceURI !== null || !SVG_ALLOWED_ATTRIBUTES.includes(attribute.name)) {
    return false;
  }
  if (localName === 'href') return value.trim().startsWith('#') && isSafeValue(value);
  return isSafeValue(value);
}

/** Cleans the children and attributes of one element in place. */
function cleanElement(element: Element): void {
  for (const attribute of [...element.attributes]) {
    if (!keepAttribute(attribute)) element.removeAttributeNode(attribute);
  }
  for (const child of [...element.childNodes]) {
    if (
      child.nodeType === 1 &&
      (child as Element).namespaceURI === SVG_NS &&
      SVG_ALLOWED_ELEMENTS.includes((child as Element).localName)
    ) {
      cleanElement(child as Element);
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
  cleanElement(root);
  return root;
}

/**
 * Parses SVG markup as `image/svg+xml`, cleans it with {@link sanitizeSvgElement} and returns an `<svg>` element imported
 * into the current document, or `undefined` for anything that is not a single well-formed `<svg>` (also `null`, a number
 * or an empty string). It never uses `innerHTML`, so nothing runs while it works. The markup needs the SVG namespace
 * (`xmlns="http://www.w3.org/2000/svg"`), as in any `.svg` file.
 */
export function parseSvgString(markup: unknown): SVGSVGElement | undefined {
  if (typeof markup !== 'string' || markup.trim() === '') return undefined;
  const parsed = new DOMParser().parseFromString(markup, 'image/svg+xml');
  const root = parsed.documentElement;
  if (!root || parsed.getElementsByTagName('parsererror').length > 0) {
    devWarn('The svg of <glass-svg-icon> is not well-formed SVG markup. The slotted svg is used.');
    return undefined;
  }
  const clean = sanitizeSvgElement(root);
  if (!clean) {
    devWarn('The svg of <glass-svg-icon> must have an <svg> root in the SVG namespace. The slotted svg is used.');
    return undefined;
  }
  return document.importNode(clean, true) as SVGSVGElement;
}
