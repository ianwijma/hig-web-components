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
  icon: typeof tablerShoppingCart | undefined;
  /** What `submit` listeners saw: the form id and its data. */
  submits: string[];
  clicks: string[];
  events: string[];
}

export const fresh = (): FixtureState => ({
  on: false,
  defaultChecked: false,
  second: false,
  emits: [],
  refuse: false,
  disabled: false,
  loading: false,
  icon: undefined,
  submits: [],
  clicks: [],
  events: [],
});

export const state = reactive<FixtureState>(fresh());
