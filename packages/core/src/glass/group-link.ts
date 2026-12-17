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

/** What a member hands over to its group. */
export interface GroupMemberInfo {
  /** The resolved, clamped corner radius in px (the value the renderers get). */
  radius: number;
  level: GlassLevel;
  tint: string | null;
  dark: boolean;
  /** The resolved renderer setting, before stepping down. */
  renderer: GlassRendererSetting;
}

/** The surface side of the link. */
export interface GroupMember {
  readonly host: HTMLElement;
  /** May read layout: the group calls it in its read phase. */
  memberInfo(): GroupMemberInfo;
  /** `true`: draw only the press glow with the `css` renderer. `false`: draw the own glass again. */
  setGrouped(grouped: boolean): void;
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

/**
 * Finds the group a surface belongs to: the first `glass-effect-group` on the composed ancestors (`parentNode`, and
 * the host at a shadow root), starting at the surface's parent. `path` is the surface plus every element passed, the group excluded.
 * Returns `null` when the walk meets another glass surface, a `[popover]`, a `dialog` or the document first, or when
 * the surface opted out or draws a group's shape.
 */
export function findGroup(surface: HTMLElement): { group: GroupHost; path: readonly Element[] } | null {
  const self = surface as SurfaceLike;
  if (self[GROUP_OPT_OUT] === true || (self[GROUP_SHAPE] ?? null) !== null) return null;
  const path: Element[] = [surface];
  let node: Node | null = surface.parentNode;
  while (node) {
    if (node.nodeType === 11) {
      node = (node as ShadowRoot).host ?? null;
      continue;
    }
    if (node.nodeType !== 1) return null;
    const element = node as Element;
    if (GROUP_MARK in element) return { group: element as unknown as GroupHost, path };
    if (GROUP_OPT_OUT in element || element.hasAttribute('popover') || element.localName === 'dialog') return null;
    path.push(element);
    node = element.parentNode;
  }
  return null;
}
