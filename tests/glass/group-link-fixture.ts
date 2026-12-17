// Bundled and loaded in real browsers by group-link.test.ts. Test only, never part of the library.
import { define, GlassButton, GlassSurface, GlassSwitch } from '../../packages/core/src/index';
import {
  GROUP_ADOPT,
  GROUP_CHANGED,
  GROUP_MARK,
  GROUP_OPT_OUT,
  GROUP_RELEASE,
  GROUP_SHAPE,
  type GroupHost,
  type GroupMember,
} from '../../packages/core/src/glass/group-link';
import { installShapeSupport } from '../../packages/core/src/glass/shape-render';
import { pendingFrameClients } from '../../packages/core/src/glass/frame-loop';

/** What a fake group recorded. */
export interface GroupCall {
  type: 'adopt' | 'release' | 'changed';
  host: HTMLElement;
  /** The tag names of the `path` of an adopt, from the surface up. */
  path?: string[];
}

/** A group that only records the calls it gets. It never draws. */
export class GlassFakeGroup extends HTMLElement implements GroupHost {
  static tagName = 'glass-fake-group';
  readonly [GROUP_MARK] = true;
  readonly calls: GroupCall[] = [];
  readonly members = new Map<HTMLElement, GroupMember>();

  constructor() {
    super();
    // The real group does this too: the shaped and member modes need the shape code.
    installShapeSupport();
  }

  [GROUP_ADOPT](member: GroupMember, path: readonly Element[]): void {
    this.members.set(member.host, member);
    this.calls.push({ type: 'adopt', host: member.host, path: path.map((element) => element.localName + (element.id ? `#${element.id}` : '')) });
  }

  [GROUP_RELEASE](member: GroupMember): void {
    this.members.delete(member.host);
    this.calls.push({ type: 'release', host: member.host });
  }

  [GROUP_CHANGED](member: GroupMember): void {
    this.calls.push({ type: 'changed', host: member.host });
  }
}

/** A plain element whose shadow root holds a glass surface: the shape of a composing component. */
export class GlassLinkHostTest extends HTMLElement {
  static tagName = 'glass-link-host-test';

  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).innerHTML =
      '<div id="wrap"><glass-surface id="inner" style="display:block;inline-size:120px;block-size:40px"></glass-surface></div>';
  }
}

/** A component that renders a group around its own `<slot>` (a toolbar): the members are in its light DOM. `slot="out"` is outside the group. */
export class GlassLinkSlotTest extends HTMLElement {
  static tagName = 'glass-link-slot-test';

  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).innerHTML =
      '<glass-fake-group id="sg"><div id="row"><slot></slot></div></glass-fake-group><div id="elsewhere"><slot name="out"></slot></div>';
  }
}

/** A component with a plain slot: a member in its light DOM has a nested slot path. */
export class GlassLinkWrapTest extends HTMLElement {
  static tagName = 'glass-link-wrap-test';

  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).innerHTML = '<span id="w"><slot></slot></span>';
  }
}

const api = {
  define: () => {
    define(GlassButton, GlassSurface, GlassSwitch);
    for (const element of [GlassFakeGroup, GlassLinkHostTest, GlassLinkSlotTest, GlassLinkWrapTest]) {
      if (!customElements.get(element.tagName)) customElements.define(element.tagName, element);
    }
  },
  pendingFrameClients,
  GROUP_OPT_OUT,
  GROUP_SHAPE,
  /** Sets the opt-out of a surface. */
  setOptOut: (surface: GlassSurface, value: boolean) => {
    surface[GROUP_OPT_OUT] = value;
  },
};

declare global {
  interface Window {
    groupLinkTest: typeof api;
  }
}

window.groupLinkTest = api;
