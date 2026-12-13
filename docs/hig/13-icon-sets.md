# 13. Open icon sets

Data, 2026-12-13: licences from the LICENSE files on jsdelivr, release data from the npm registry, shapes from the SVGs.
Picture: `img/13-icon-sets.png`.

## Decision

Decided 2026-12-13 by the owner:
- **Tabler Icons is the supported icon set.**
- No own icon set in the first release.
- Animated Apple-like icons are a follow-up.
- Apple's SF Symbols may not be shipped (licence: [04-typography-icons-licensing.md](04-typography-icons-licensing.md) section 3.1 "SF Symbols licence"; alternatives: section 4 "Icon alternatives").

## Picture

![](img/13-icon-sets.png)

The same 12 concepts in five sets, outline and filled, plus a sample button.

## Comparison

| Set | Licence | Icons | Filled | Line weight | Stroke-based SVG | Latest release |
|---|---|---|---|---|---|---|
| Tabler | MIT | 5,579 outline | 1,373 | adjustable (2px default) | yes | 3.58.0, 12 Dec 2026 |
| Ionicons | MIT | 1,357 | all (outline, filled, sharp) | fixed | yes | 8.1.1, 19 Nov 2026 |
| Lucide | ISC | 2,509 | none | adjustable | yes | 1.91.0, 12 Dec 2026 |
| Phosphor | MIT | 1,512 per weight | all; 6 weights + duotone | 6 fixed steps | no (filled outlines) | 2.1.1, Mar 2024 |
| Material Symbols Rounded | Apache-2.0 | 3,949 | all | variable | no data | @material-symbols/svg-400 0.51.0 |

## Why Tabler

- Largest set, MIT licence, very active.
- Round caps and joins.
- Stroke width can be thinned toward Apple's look.
- Stroke paths allow line-draw animation later.
- The package declares `sideEffects: false` (tree shaking). The library is one package that relies on tree shaking.

### Known gaps of Tabler

- Filled versions exist for only about a quarter of the icons. In the 12 tested concepts there is no filled chevron-left and no filled share.
- `share` is the three-node Android style. The picture uses `share-2` for the iOS box-and-arrow look.
- `home` is named `home` (not `house`).

### Runner-up notes

- Ionicons: the most iOS-like shapes and names out of the box, but the smallest set.
- Lucide: no filled icons.
- Phosphor: last npm release is March 2024; its SVGs cannot be line-animated.

## Excluded

| Set | Why |
|---|---|
| Framework7 Icons | Names match SF Symbols one for one (e.g. `ellipsis_circle`, `gear_alt`). SVG paths use SF-export-style 4-decimal coordinates. |
| Flutter Cupertino Icons | Same names. Its LICENSE is Framework7's MIT, so it derives from Framework7 Icons. |
| Hugeicons | Free tier is one style only. Ships as JS modules. |

For Framework7 Icons and Cupertino Icons, tracing of SF Symbols is inferred, not proven. They are not shipped because of the risk.

## Names of the 12 test concepts

| Concept | Tabler | Ionicons | Lucide | Phosphor | Material Symbols |
|---|---|---|---|---|---|
| back | chevron-left | chevron-back | chevron-left | caret-left | chevron_left |
| share | share-2 | share-outline | share | export | ios_share |
| search | search | search-outline | search | magnifying-glass | search |
| settings | settings | settings-outline | settings | gear | settings |
| close | x | close | x | x | close |
| check | check | checkmark | check | check | check |
| plus | plus | add | plus | plus | add |
| trash | trash | trash-outline | trash | trash | delete |
| heart | heart | heart-outline | heart | heart | favorite |
| more | dots-circle-horizontal | ellipsis-horizontal-circle-outline | circle-ellipsis | dots-three-circle | pending |
| home | home | home-outline | house | house | home |
| person | user | person-outline | user | user | person |

## Single-SVG URL patterns

All returned 200.

| Set | URL |
|---|---|
| Tabler | `https://cdn.jsdelivr.net/npm/@tabler/icons@3.58.0/icons/outline/<name>.svg` and `/icons/filled/<name>.svg` |
| Ionicons | `https://cdn.jsdelivr.net/npm/ionicons@8.1.1/dist/svg/<name>.svg` |
| Lucide | `https://cdn.jsdelivr.net/npm/lucide-static@1.91.0/icons/<name>.svg` |
| Phosphor | `https://cdn.jsdelivr.net/npm/@phosphor-icons/core@2.1.1/assets/regular/<name>.svg` and `/assets/fill/<name>-fill.svg` |
| Material Symbols | `https://cdn.jsdelivr.net/npm/@material-symbols/svg-400@0.51.0/rounded/<name>.svg` and `<name>-fill.svg` |

## Sources

- The LICENSE file on jsdelivr for each package above.
- https://raw.githubusercontent.com/flutter/packages/main/third_party/packages/cupertino_icons/LICENSE
- https://hugeicons.com/pricing
- npm registry (versions and dates).

## Not verified

- No side-by-side with real SF Symbols. Closeness was judged from the SVGs and the picture.
- Per-icon ES module packages (`@tabler/icons-*` variants) not checked.
- Iconoir, Remix and Fluent were only checked for licence and release date.
- Whether the picture's Tabler share icon is `share-2`. The designer was told to prefer it; confirm in the build phase.

## Open for the build phase

- Which stroke width to use by default.
- What to do where Tabler has no filled twin (e.g. selected tab-bar icons).
- Mapping of the icons the components need themselves.
