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
  /** The Fake fixture (a form control that is not Glass): models of its `.trim`, `.number` and `.lazy` fields and of
   *  its array field, and every value the app was told. `refuse` also applies to `text` and `list`. */
  text: string;
  textEmits: string[];
  num: number;
  numEmits: unknown[];
  lazy: string;
  lazyEmits: string[];
  list: string[];
  listEmits: string[][];
  /** v-model of the radio group of the Model fixture. */
  size: string;
  /** v-model of the tree and the column view of the Hierarchy fixture. */
  file: string;
  /** v-model of the time and the countdown picker of the Wheels fixture. */
  time: string;
  /** The ColorImage fixture: v-model of the colour well and picker, and of the image well (the file name). */
  tint: string;
  photo: string;
  /** The path of the navigation stack of the Navigation fixture. */
  path: string[];
  /** v-model of the digit entry of the Code fixture. */
  code: string;
  /** v-model of the checkbox of the Model fixture, which has a text field in its label. */
  agree: boolean;
  /** The Props fixture: a gradient (an object, or the JSON text of one, or nothing) and a platform. */
  gradient: unknown;
  /** The PopUpButtonValue fixture: v-model of the first pop-up button, the model of the second, and what the second emitted. */
  choice: string;
  choice2: string;
  choiceEmits: string[];
}

export const fresh = (): FixtureState => ({
  file: 'notes',
  time: '10:30',
  tint: '#0088ff',
  photo: '',
  path: ['home'],
  code: '',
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
  text: 'a',
  textEmits: [],
  num: 5,
  numEmits: [],
  lazy: '',
  lazyEmits: [],
  list: [],
  listEmits: [],
  size: 'a',
  agree: true,
  gradient: undefined,
  choice: 'p',
  choice2: 'a',
  choiceEmits: [],
});

export const state = reactive<FixtureState>(fresh());
