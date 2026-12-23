// glass-page-sheet (S20, C4-13): a centred card in a regular width, the bottom sheet in a compact one. The tests are in page-sheet-suite.ts.
import { cardSheetSuite } from './page-sheet-suite';

// 704 wide (provisional), and as high as the window minus the gap above and below.
cardSheetSuite({ tag: 'glass-page-sheet', card: { width: 704, height: 10_000 } });
