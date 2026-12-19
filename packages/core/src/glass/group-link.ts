// The link between a glass surface and a glass-effect-group (S01). Internal: nothing here is exported from `index.ts`.
// A surface that finds a group hands its look over to it and draws only its press glow (`member`). Without a group
// the only cost is one walk up the composed ancestors when the surface connects.
import type { GlassLevel } from '../config/settings';
import type { GlassRendererSetting } from './renderer';

/** Set on a glass-effect-group: `GROUP_MARK in element` tells a group from any other element. */
export const GROUP_MARK = Symbol('glass.group.mark');
/** `group[GROUP_ADOPT](member, path)`: a surface joined the group. `path` is the surface and every composed ancestor up to the group (excluded). */
export const GROUP_ADOPT = Symbol('glass.group.adopt');
/** `group[GROUP_RELEASE](member)`: a surface left the group (disconnected, opted out, or got a shape). */
export const GROUP_RELEASE = Symbol('glass.group.release');
/** `group[GROUP_CHANGED](member)`: the member's look changed (pressed, level, tint, radius, renderer setting, dark). */
export const GROUP_CHANGED = Symbol('glass.group.changed');
/** `surface[GROUP_OPT_OUT] = true`: the surface is never a member. A setter on every `glass-surface`; `GROUP_OPT_OUT in element` also marks a glass surface. */
export const GROUP_OPT_OUT = Symbol('glass.group.optOut');
/** `surface[GROUP_SHAPE] = shape`: a group's shape surface draws this merged shape. A surface with a shape is never a member. */
export const GROUP_SHAPE = Symbol('glass.group.shape');

/**
 * `surface[GROUP_BOX] = box`: a group's shape surface gets its new box together with the shape it is drawn with. The surface writes
 * the `style` text in its next write phase (never in a read) and draws with the rect it derives from the old box and the new one, so
 * the new box and the new outline reach the screen together (the frame loop runs what a client asks for inside a write in the next
 * frame). A setter only.
 */
export const GROUP_BOX = Symbol('glass.group.box');

/** A box in the group's px (relative to the group's padding box). */
export interface GroupBoxRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What a group hands a shape surface that has a box already: the `style` text, the box that is applied now and the one that replaces it. */
export interface GroupBox {
  css: string;
  from: GroupBoxRect;
  to: GroupBoxRect;
}

/** `surface[GROUP_JOINED]`: true while the surface is a member of a group (the group draws its glass, so it is no auto-pick host and uses no WebGL slot). */
export const GROUP_JOINED = Symbol('glass.group.joined');

/**
 * `surface[GROUP_DRAWN]`: the shape this surface last handed to its renderer (a group's shape surface), or `null` (none yet, or a
 * plain surface). The group reads it to keep the old glass until the new glass has been drawn.
 */
export const GROUP_DRAWN = Symbol('glass.group.drawn');

/** What a member hands over to its group. */
export interface GroupMemberInfo {
  /** The resolved, clamped corner radius in px (the value the renderers get). */
  radius: number;
  level: GlassLevel;
  tint: string | null;
  dark: boolean;
  /** The resolved renderer setting, before stepping down. */
  renderer: GlassRendererSetting;
  /** The look drawn over the surface. Members with another look do not merge. Empty: none. */
  look: string;
}

/** The surface side of the link. */
export interface GroupMember {
  readonly host: HTMLElement;
  /** May read layout: the group calls it in its read phase. */
  memberInfo(): GroupMemberInfo;
  /** `true`: draw only the press glow with the `css` renderer. `false`: draw the own glass again. */
  setGrouped(grouped: boolean): void;
  /** True when the member has drawn its own glass and still does: the group keeps it until its shape surface has drawn. */
  hasOwnGlass(): boolean;
}

/** The group side of the link. */
export interface GroupHost extends HTMLElement {
  [GROUP_ADOPT](member: GroupMember, path: readonly Element[]): void;
  [GROUP_RELEASE](member: GroupMember): void;
  [GROUP_CHANGED](member: GroupMember): void;
}

/** What `findGroup` reads of a surface. */
interface SurfaceLike extends HTMLElement {
  [GROUP_OPT_OUT]: boolean;
  [GROUP_SHAPE]: unknown;
}

/** True when the slot belongs to the shadow root of a group (the group's own template slot, which is not part of a member's path). */
function isGroupSlot(slot: HTMLSlotElement): boolean {
  const host = (slot.getRootNode() as ShadowRoot).host as Element | undefined;
  return host !== undefined && GROUP_MARK in host;
}

/**
 * Finds the group a surface belongs to: the first `glass-effect-group` on the flattened ancestors, starting at the surface. At each
 * element the walk goes to its assigned `slot` first (a member in the light DOM of a component that renders a group around its
 * `<slot>`), else to its `parentNode`, and from a shadow root to its host. The group's own template slot is skipped.
 * `path` is the surface plus every element passed (slots included), the group excluded.
 * Returns `null` when the walk meets another glass surface, a `[popover]`, a `dialog` or the document first, or when
 * the surface opted out or draws a group's shape.
 */
export function findGroup(surface: HTMLElement): { group: GroupHost; path: readonly Element[] } | null {
  const self = surface as SurfaceLike;
  if (self[GROUP_OPT_OUT] === true || (self[GROUP_SHAPE] ?? null) !== null) return null;
  const path: Element[] = [surface];
  let current: Element = surface;
  for (;;) {
    const slot = current.assignedSlot;
    let node: Node | null = slot && !isGroupSlot(slot) ? slot : current.parentNode;
    if (node && node.nodeType === 11) node = (node as ShadowRoot).host ?? null;
    if (!node || node.nodeType !== 1) return null;
    const element = node as Element;
    if (GROUP_MARK in element) return { group: element as unknown as GroupHost, path };
    if (GROUP_OPT_OUT in element || element.hasAttribute('popover') || element.localName === 'dialog') return null;
    path.push(element);
    current = element;
  }
}
