// Entry of the tree-shake test: an app that uses one icon. It imports through the two public
// entries of the package (`@hig-web-components/core` and `.../icons/tabler`), as an app does.
import { GlassTablerIcon } from '../../packages/core/src/index';
import { tablerHome } from '../../packages/core/src/icons/tabler';

export { GlassTablerIcon, tablerHome };
