// The state the fixture components share with the test. The test reads and writes it from the page, the way an app
// would change its own data.
import { reactive } from 'vue';
import { tablerShoppingCart } from '../../../packages/core/src/icons/tabler.generated';

export interface FixtureState {
  /** v-model of the first switch. */
  on: boolean;
  /** `defaultChecked` of the first switch: what a form reset returns to. */
  defaultChecked: boolean;
  /** Model of the second switch, which counts its updates and can refuse them. */
  second: boolean;
  /** Every value the second switch emitted. */
  emits: boolean[];
  refuse: boolean;
  disabled: boolean;
  loading: boolean;
  /** `gestures` of the Props switch: a boolean or the strings `on` and `off`. */
  gestures: boolean | 'on' | 'off' | undefined;
  icon: typeof tablerShoppingCart | undefined;
  /** What `submit` listeners saw: the form id and its data. */
  submits: string[];
  clicks: string[];
  events: string[];
  /** The Unmount fixture: `a` unmounts itself in its update handler, `b` is accepted late (or never), `c` has no model. */
  showA: boolean;
  a: boolean;
  b: boolean;
  acceptLater: boolean;
  c: boolean | null | undefined;
}

export const fresh = (): FixtureState => ({
  on: false,
  defaultChecked: false,
  second: false,
  emits: [],
  refuse: false,
  disabled: false,
  loading: false,
  gestures: undefined,
  icon: undefined,
  submits: [],
  clicks: [],
  events: [],
  showA: true,
  a: false,
  b: false,
  acceptLater: false,
  c: undefined,
});

export const state = reactive<FixtureState>(fresh());
