// Entry of the tree-shake test: an app that imports the alert class and the helper, and does not define anything.
import { alert, GlassAlert } from '../../packages/core/src/index';

export { alert, GlassAlert };
