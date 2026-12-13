# 10. Figma kit metrics (iOS/iPadOS 27 and macOS 27 community kits)

Measured 2026-12-13 from the owner's copies of Apple's official Figma UI kits through the Figma REST API. Every number below was read from the API JSON, none from memory.

**Licence note.** Apple's design resources come under Apple's licence terms. This document records measurements only (sizes, radii, spacings, colours, effect parameters, type settings). No glyph outlines, images, icons or other assets from the kits are copied into the repo.

Conventions:
- Units are Figma px = CSS px = pt (1x).
- `iOS` = file "iOS and iPadOS 27 (Community)", key `LYHmsYZwrg5SMbo4lJxhA2`. `mac` = file "macOS 27 (Community)", key `kgHNclkUvOQRJT7NY9o9Xr`.
- Provenance column: `Page > node name {node id}`. The id is the variant (COMPONENT) node unless a sub-node is named. Re-check in Figma with `?node-id=<id with : replaced by ->`.
- `r` = cornerRadius, `rr` = rectangleCornerRadii (TL,TR,BR,BL), `sm` = cornerSmoothing (0.6 = Apple squircle setting in Figma). Radius 100, 500, 1000, 296 on a control means "fully round / capsule" (value larger than half the height).
- `pad` = auto-layout padding top/right/bottom/left. `gap` = itemSpacing.
- Colours are the resolved sRGB value the API reports for the default mode of the node, as hex, `/a` = alpha. Many fills are bound to Figma variables (the API marks them `boundVariables`), but the variables endpoint is not available to this token (see "How this was extracted"), so only the resolved values are known, not the variable names.
- Weights are Figma/SF Pro variable weights as reported (400, 510, 590, 700 ...), not CSS keywords.

---

## 1. iOS / iPadOS 27

### 1.1 Buttons (page "Buttons")

Variant properties seen: `Size` (Small / Medium / Large), `Style`, `Label Style` (Icon only / Title only / ...), `Is Enabled`, `Destructive`.

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| height | 28 | px | Size=Small, Bordered, Title only | Buttons > Button - Content Area {5:108699} |
| height | 34 | px | Size=Medium, Bordered, Title only | Buttons > Button - Content Area {5:108675} |
| height | 50 | px | Size=Large, Bordered, Title only | Buttons > Button - Content Area {5:108651} |
| width (hug, label "Play") | 49 / 57 / 73 | px | Small / Medium / Large | same nodes |
| padding (T/R/B/L) | 4/10/4/10, gap 3 | px | Small | {5:108699} |
| padding | 7/14/7/14, gap 4 | px | Medium | {5:108675} |
| padding | 14/20/14/20, gap 4 | px | Large | {5:108651} |
| corner radius | 1000 (capsule), sm 0.6 | px | Bordered, Bordered - Prominent, all sizes | {5:108651} {5:108579} |
| corner radius | 12 (Large) and 40 (Medium, Small), sm 0.6 | px | Borderless, Title only | {5:108795} {5:108819} {5:108843} |
| icon-only size | 28x28 / 34x34 / 50x50, r 500, sm 0.6 | px | Small / Medium / Large, Icon only | {40:59272} {40:59280} {40:59288} |
| fill | #767680/0.12 | colour | Bordered (light) | {5:108651} |
| fill | #0088FF | colour | Bordered - Prominent | {5:108579} |
| label colour | #0088FF (Bordered), #FFFFFF (Prominent), #3C3C43/0.3 (disabled) | colour | Title only | {5:108653} {5:108581} {5473:20462} |
| label text style | SF Pro 17 / 400, line height 22, letter spacing -0.43 (style Body/Regular) | px | Large | {5:108653} |
| label text style | SF Pro 15 / 400, line height 20, letter spacing -0.23 (style Subheadline/Regular) | px | Medium and Small | {5:108677} {5:108701} |
| disabled | label colour #3C3C43/0.3, fill #767680/0.12 stays | colour | Is Enabled=False | {5473:20461} |

Liquid Glass buttons (page "Buttons", set "Button - Liquid Glass - Text", "... - Symbol"):

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| size (label "Label") | 60x28 / 69x34 / 85x50 | px | Small / Medium / Large, Style=Glass | Buttons > Button - Liquid Glass - Text {10456:14504} {10456:14456} {5473:21932} |
| padding | 5/10/5/10 gap 4 / 8/12/8/12 gap 4 / 16/20/16/20 gap 4 | px | Small / Medium / Large | same |
| radius | 1000, sm 0.6 | px | all | same |
| symbol button | 50x50, r 1000, pad 0, gap 4 | px | Style=Glass | Buttons > Button - Liquid Glass - Symbol {10456:9821} |
| label text | SF Pro 17 / 510, lh 18, ls 0, colour #1A1A1A | px | Large Glass | {5473:26005} sub-node {I5473:26005;5522:11829} |
| disabled label | opacity 0.5 on Prominent text | opacity | Is Enabled=False, Glass Prominent | {10456:14397} |
| surface | see 4.2 "Glass recipe (small/button)" | - | - | BG instance {5583:24021} |

### 1.2 Toggle / switch (page "Toggles")

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| track size | 64x28, r 100, sm 0.6 | px | all states | Toggles > Toggle - Switch {27:68905} {10456:1236} |
| track fill off | #3C3C43/0.3 | colour | Is On=False | {10456:1236} |
| track fill on | #34C759 | colour | Is On=True | {27:68905} |
| disabled | node opacity 0.5 | opacity | Is Enabled=False | {10456:1252} {10456:1256} |
| knob (idle) | 38x24, r 100, sm 0.6, fill #FFFFFF | px | State=Idle | Toggle - Switch > Knob {508:69988} |
| knob (pressed) frame | 58x38, r 100 | px | State=Pressed | Knob {10456:1239} |
| pressed knob glass layer | 60x40, r 1000, fill #FFFFFF/0.09, stroke #CCCCCC 0.5 LINEAR_BURN | px | State=Pressed | Glass Effect {10456:1593} |
| pressed knob shadow layer | 58x38, layer blur 6, opacity 0.5, stroke #000000 1 | px | State=Pressed | Shadow {10456:1592} |
| pressed knob specular | 58x38, fill #FFFFFF MULTIPLY, inner shadows (y -3, blur 0.5, spread -2.25, #282828) and (y 3, blur 0.5, spread -2.25, #282828) | px | State=Pressed | Specular Light {10456:1594} |
| on/off mark (accessibility label) | hidden layer (`visible:false`, "AX Label" {10456:1242} {10456:1238}); values not used | - | - | removed in verification |

### 1.3 Slider (page "Sliders")

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| row size | 400x52, pad 0/16/1/16 | px | State=Disabled (all values 0..100%) | Sliders > Sliders {10456:2225} |
| track | 282x6 component (_Track {5428:5456}); in the row the Track instance is 280x6 {10456:2230}; r 3, sm 0.6, fill #787878/0.2 | px | - | Sliders > _Track {5428:5456}, instance in Stack {10456:2229} |
| disabled slider | whole "Frame" row (symbols + stack) at node opacity 0.5 | opacity | State=Disabled | Frame {10456:2227} |
| filled track | 6 high, r 3, fill #0088FF | px | - | _Fill {5441:3942} |
| knob idle | 38x24, r 100, sm 1, fill #FFFFFF | px | State=Idle | _Knob - Idle > Knob {5437:1568} |
| knob idle shadows | drop (x0,y6,blur13,spread0,#000000/0.12) and (x0,y0.5,blur4,spread0,#000000/0.12) | px | - | {5437:1568} |
| knob pressed | 58x38 frame, glass layer 60x40, shadow layer layer-blur 6 at opacity 0.4, sm 1 | px | State=Pressed | _Knob - Pressed {10456:2324} |
| tick | 4x4 circle, #3C3C43/0.18 | px | - | _Ticks {5430:5333} (282x4, gap 16, space-between) |
| min/max symbol | 32x50 slot, SF Pro 17 / 590, colour #3C3C43/0.6 | px | - | {10456:2228} |
| gap track to symbols | 12 | px | - | Frame {10456:2227} |

### 1.4 Stepper (page "Steppers")

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| stepper size | 92x32, r 100, sm 0.6 | px | - | Steppers > Stepper {5415:17699} |
| half button | 46x32 | px | Style=Default | _Decrement {5415:17689}, _Increment {5415:17696} |
| half fill | #767680/0.12 default; #747480/0.08 disabled; pressed = #747480/0.08 plus a #000000/0.08 LINEAR_BURN layer | colour | Style=Default / Disabled / Pressed | {5415:17689} {5415:17685} {5415:17687} |
| separator | 1x24, r 8, #3C3C43/0.3 | px | - | {5415:17700} |
| glyph | SF Pro 17 / 590, lh 22, ls -0.43 | px | - | {5415:17690} |

### 1.5 Segmented control (page "Segmented Controls")

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| control height | 32 | px | Size=Small | Segmented Controls > Segmented Control {10460:170} |
| control height | 50 | px | Size=Large | {10460:177} |
| control width in kit | 370 (stretches) | px | both | same |
| track | r 100, sm 0.6, fill #767680/0.12; node opacity 0.5 on the "Is Enabled=True" variants {10460:170} {10460:177} (opacity 1 on the Disabled variants {488:60882} {10460:134}) | px | - | {10460:170} |
| inner padding / gap | 2 / 4 (Segments slot pad 2/2/2/2, gap 4) | px | Small | Segments {10460:171} |
| option | 28 high (Small), r 1000, sm 1, pad 3/6/3/6 | px | - | _Option {10456:16912} |
| selected option fill | #FFFFFF, drop shadow (x0,y2,blur20,spread0,#000000/0.06) | colour | Is Selected=True | {10456:16912} |
| label | SF Pro 13.333 / 590 (selected), 510 (unselected), lh 18, ls -0.08, colour #000000 | px | - | {10456:16908} {10456:16910} |

### 1.6 Text field, search, pop-up button

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| list text field row | 402x52, pad 0/16/0/16, separator 1 px #E6E6E6 | px | State=Placeholder | Text Fields > Text Field {553:23061} |
| value text | SF Pro 17 / 510, lh 20, ls -0.43, placeholder colour #3C3C43/0.3 | px | - | Value {553:23064} |
| alert text-field group | 272x104 (frame "Fields"), pad 0, holds two 272x52 rows | px | - | Alerts > Text Field > Fields {12616:831} |
| alert text-field background (component) | 160x52, r 26, sm 0.6, fill #787880/0.16 (light), #767680/0.12 (dark) | px | Mode=Light / Dark | Alerts > _Text Field Background {5469:8387} {5469:8386} |
| search capsule (toolbar) 44 pt | 190x44, r 296, sm 1, pad 0/10/0/11, gap 4 | px | State=Value | Toolbars > _Search - 44pt {5565:33301} |
| search capsule 48 pt | 190x48, same padding | px | State=Typing | Toolbars > _Search - 48pt {5565:35246} |
| search text | SF Pro 17 / 510, lh 20.287, ls 0 | px | - | {5565:34079} |
| sidebar search field | 200x44, r 100, pad 11/11/11/11, fill #787880/0.16 (light) #787880/0.32 (dark) | px | State=Typing | Sidebars > _Search Field {5840:30489} {5840:30472} |
| pop-up button (list) | 65x44, pad 13/0/13/0, gap 3, text SF Pro 18 / 590 colour #0088FF | px | Is Enabled=True | Pop-up Buttons > Popup Button {410:50568} |

### 1.7 Progress and page control

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| progress bar track | 370x4, r 100, sm 0.6, fill #787878/0.2 | px | Value=100% | Progress Indicators > Progress Bar - Determinate Linear > Track {495:46311} |
| progress bar filled | 4 high, r 100, fill #0088FF | px | - | Filled {495:46312} |
| progress frame | 402x44, pad 20/16/20/16, gap 3 | px | - | {9:56118} |
| spinner size | 14 / 20 / 35 | px | Small / Regular / Large | Progress Bar - Indeterminate Circular {5425:3443} {5425:3432} {10434:8231} |
| spinner (Regular) | 8 ticks, tick rect 2.667x6.667 r 4, colour #3C3C43/0.6, opacity ramp 1, .87, .75, .63, .51, .39, .27, .15 | px | Regular | Spinner {5425:3433} |
| page dot | 8x8 circle; overflow dot 6x6 | px | Is Active / Type=Overflow | Page Controls > _Page Indicator {10520:3258} {10520:3594} |
| page control row | 402x44 | px | Pages=1-6 | Page Control {10520:3447} |
| toolbar page-dots capsule | 168x48 (8+ dots), 152x48 (7), 136x48 (6), r 50, pad 20/24/20/24, gap 8 | px | Dots=8+/7/6 | Toolbars > _Toolbar page control {5704:38676} {5704:38783} {5704:38861} |
| toolbar page dot colours | #BFBFBF unselected, #1A1A1A selected; read from the "Mode=Dark" nodes, the Light variants have identical values | colour | Mode=Dark (= Light) | Toolbars > _Page Dots {5811:30647} {5811:30648} |

### 1.8 Date picker (page "Date and Time Pickers")

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| compact date button | 204x34, r 6, sm 0.6, gap 6 | px | State=Default | Date and time - Collapsed {30:53923} |
| calendar popup | 370x377, r 13, sm 0.6, pad 0/12/0/12, glass recipe "Material" (see 4.2) | px | Style=Compact | Date and time - Pickers {51:60427} |
| inline calendar | 370x377, pad 0/16/0/16, fill #FFFFFF | px | Style=Inline | {51:56014} |
| header | 346x40, pad 13/6/3/8 | px | - | Header {495:46785} |
| day cell | 38x38; selected = circle fill #000000 (light), current+selected fill #0088FF | px | State=Selected / Current and Selected | _Day {50:63910} {50:63912} |
| week row | 338x38, space-between | px | - | _Week {50:63951} |
| time row | 346x52, bottom stroke #000000/0.12 | px | - | Time {513:92771} |

No picker wheel (UIPickerView) component exists in this kit (see "Still missing").

### 1.9 Navigation bar / toolbar (page "Toolbars")

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| top bar iPhone, compact title | 402x54, pad 0/16/10/16, gap 5 | px | Style=Compact Large | Toolbars > Toolbar - Top - iPhone {5553:32641} |
| top bar iPhone, large title | 402x125, pad 0/0/10/0, gap 10 (controls row 402x44, pad 0/16/0/16; title block 402x61) | px | Style=Large Title | {5553:39602} |
| top bar iPhone, title 2 lines left | 402x54, pad 0/16/10/16, gap 10 | px | Style=Title 2 Line Left | {5553:39536} |
| top bar in sheet (iPhone Duo) | 600x74 (title 2 line), 600x76 (compact), 600x138 (large title), pad 16/16/10/16 | px | Sheet=True | Toolbar - Top - iPhone Duo {12886:11597} {12886:11607} {12886:11617} |
| top bar iPad | 820x54 (compact large), 820x131 (large title + tab bar), pad 0/10/10/10 | px | Style / Tab Bar | Toolbar - Top - iPad {5564:42177} {5572:23773} |
| bar button (44 pt) | 44x44 capsule, r 296, sm 1, pad 0/2/0/2 (back), 0/4/0/4 (symbol group) | px | Type=Back / Symbol | _Buttons - 44pt {5432:23136}, Button Group {5567:5054} |
| bar button text (44 pt) | 73x44, pad 0/8/0/8, gap 12 | px | Type=Text | {5432:23118} |
| bar button (48 pt) | 48x48 (symbol), 69x48 (text), r 296, sm 1, pad 0/6/0/6, gap 18 / 12 | px | Type=Symbol / Text | _Buttons - 48pt {5565:35671} {5565:35638} |
| inner button (36 pt) | 36x36 symbol, 57x36 text (pad 0/6/0/6), back item 36x36 pad 0/8/0/8 gap 2; r 100 | px | - | _Button - Symbol {5565:34895}, _Button - Text {5565:34912}, _Back Bar Button Item {5565:34929} |
| selected inner button fill | #0088FF light, #0091FF dark | colour | State=Selected | {5431:2182} {5565:34916} |
| large title | SF Pro 34 / 700, lh 41, ls 0.4 (style Large Title/Emphasized) | px | - | Title {5827:57542} |
| subtitle | SF Pro 15 / 510, lh 20, ls -0.23, colour #727272 | px | - | Subtitle {5827:57543} |
| bottom toolbar iPhone | 402x84, pad 4/28/32/28; Search-with-focus gap 12 | px | Type=Buttons + Page Dots / Search with Focus | Toolbar - Bottom - iPhone {5704:39190} {5432:24143} |
| bottom toolbar iPad | 500x58, pad 4/10/10/10 | px | - | Toolbar - Bottom - iPad {8515:13163} |
| search accessory (iPad) | 820x44, gap 8 (Show Filters) | px | - | _Search Accessory {5573:24625} |
| status bar iPhone | 402x62, pad 3/8/0/8 | px | iPhone 18 Pro Max | Status Bars > Status Bar - iPhone {13016:4166} |
| menu bar item (iPad) | 59x32, r 100, pad 0/10.5/0/10.5, fill #767680/0.12 LINEAR_DODGE, drop (x0,y2,blur16,#000000/0.08) | px | Selected=True | Status Bars and Menu Bars > _Menu bar item {10465:36246} |
| iPad status/menu bar | 1210x32, pad 0/16/0/16 | px | - | {10465:36541} |

### 1.10 Tab bar (page "Tab Bars")

Floating glass bar. In the kit the bar frame holds a capsule glass surface (62 high) around tab buttons (54 high), plus a separate round search tab.

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| tab bar frame iPhone | 402x95, pad 16/25/25/25, gap 16 | px | Minimized=False, Tabs=5, Type=Prominent Tab | Tab Bars > Tab Bar - iPhone {10508:1544} |
| tab bar frame iPhone, 3 tabs | 402x95, pad 16/25/25/25 | px | Tabs=3 | {10508:1109} |
| tab bar frame minimized | 402x88, pad 16/32/32/32, gap 16 | px | Minimized=True | {10508:1516} |
| glass capsule (5 tabs) | 290x62, r 1000, sm 0.6 | px | Minimized=False | BG {10508:1546} |
| tab buttons row | 282x54, pad 0/2/0/2, gap -8 | px | - | Tab Bar Buttons with Prominent Tab {10508:1545} |
| tab button (unselected) | 72x53.5 (75.5 wide in a 5-tab bar), pad 6/8/7/8, gap 0.5 | px | Selected=False | _Tab Bar Button - iPhone {5535:23119} |
| tab button (selected) | 72x54, selection pill 76x54 (80x54 in the bar), r 100, fill #EDEDED light | px | Selected=True | {5535:23117}, Selection {5535:23137} |
| tab icon | SF Pro 18 / 590, lh 28 (28 high slot) | px | - | {10464:35321} |
| tab label | SF Pro 10 / 590, lh 12, ls -0.1 (0 in instances) | px | - | {10464:35322} |
| tab tint | selected = #0088FF layer (LINEAR_BURN in the component, plus #FFFFFF/0.5 layer); unselected label #1A1A1A | colour | - | {10464:35324} |
| search tab (round) | 54x54 hit, glass 62x62 r 1000, gap -10 | px | Prominent Tab | Search {10508:1551} {10508:1552} |
| minimized: glass | 48x48 r 1000 for the selected-tab capsule and for the search capsule | px | Minimized=True | {10508:1518} {10508:1524} |
| minimized: tab | 40x40, selection 44x40 | px | - | Tab {10508:1519} |
| round tab button | 54x54, pad 6/8/7/8, gap 1 | px | Round | _Tab Bar Button Round - iPhone {5535:23152} |
| iPhone Duo tab bar | 48x270 (5 tabs), 48x220 (4), 48x108 / 48x48 minimized, vertical, gap 12 | px | Type / Minimized | Tab Bar - iPhone Duo {12887:21085} {12887:21069} {12887:21095} {12887:20974} |
| iPad tab bar | 491x44, pad 4/4/4/4; button 36 high (54x36 symbol, 75x36 / 77x36 text), pad 8/16/8/16 (symbol), 8/18/8/18 (text), gap 10 | px | - | Tab Bar - iPad {2524:7957}, _Tab Bar Button - iPad - Symbol {5569:8168}, - Text {5569:7317} |

### 1.11 Sheets, alerts, action sheets, popovers

| Component | Property | Value | Unit | Provenance |
|---|---|---|---|---|
| Sheet iPhone | frame | 402x874 screen; sheet radius rr 38,38,0,0 | px | Sheets > Sheet - iPhone {10525:1633} (Medium), {10525:1638} Frame {10525:1640} (Large) |
| Sheet iPhone | Large detent top offset | 62 (sheet body 402x812) | px | {10525:1638} pad-top 62 |
| Sheet iPhone | Medium detent height | 459 of 874 (ratio 0.5252), body 390 wide | px | Sheet {10525:1635} |
| Sheet iPhone | content top padding | 16 | px | Content {10525:1696} |
| Sheet iPhone | background overlay | fill #000000/0.20 | colour | Overlay {10525:1634} |
| Sheet iPhone | Large shadow | drop (x0,y15,blur75,spread0,#000000/0.18), fill #FFFFFF | px | Frame {10525:1640} |
| Sheet iPad | frame | 936x852, r 32, drop (x0,y15,blur75,#000000/0.18), fill #FFFFFF | px | Sheet - iPad {5719:30145} |
| Grabber | size | 60x4, r 100, 6 pt from top (10 high slot pad-top 6) | px | Grabber {5827:57545}, {10525:1691} |
| Grabber | colour | #CCCCCC light, #333333 dark | colour | {5827:57545} {5827:57567} |
| Alert | width / pad | 300, pad 14/14/14/14; side-by-side height 307 with a title+message, stacked 419 | px | Alerts > Alert {65:57149} {61:67601} |
| Alert | surface | glass 300x307, r 34, sm 0.6 (see 4.2 "Alert/menu glass") | px | Glass Effect {I5446:7340;10411:18582} |
| Alert | title / message | SF Pro 17 / 590 (lh 22, ls -0.43) / SF Pro 17 / 400 (lh 22, ls -0.43); block pad 8/8/24/8, gap 10 | px | {65:57151} {65:57152} {65:57150} |
| Alert | buttons | 48 high, r 100, sm 0.6, pad 13/16/13/16, gap between 8, label SF Pro 17 / 590 | px | Button {5446:6990} |
| Alert | button fills | normal #787880/0.16 (light), #767680/0.12 (dark); default role #0088FF with white label; Dark default role fill #000000/0.67 layer | colour | _Buttons {5446:6654} {5446:6658} {5446:6676} |
| Alert | overlay | r 20, sm 1, fill #29293A/0.23 | colour | _Overlay - Alerts {12956:27840} |
| Alert | text field inside | 272x123, r 26 (2 rows 104 high) | px | Text Field {12616:942} |
| Action sheet | frame | 300x296, pad 14/14/14/14, glass r 34, actions 272x48 r 100 sm 0.6, gap 8, destructive label #FF383C | px | Action Sheets > Action Sheet {5446:10266}, Action {5446:10275} |
| Popover (iPad) | surface | body r 38, sm 0.6; background blur 130; drop shadow (x0,y10,blur100,#000000/0.3); fill = material "Thick" (see 4.1) | px | Popovers > Popovers (iPad Only) {61:65449}, Background {513:95247} |
| Popover (iPad) | arrow | 56x13 | px | Arrow {5433:21608} |

### 1.12 Menus and context menus (pages "Menus", "Contextual Menus")

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| menu width | 238 (menu), 250 (context menu); inner list pad 0/16/0/16 | px | Mode=Dark / Context Menu Vertical | Menus > Menu {5908:6481}, Contextual Menus > Menu {548:46831} |
| menu radius | 34, sm 0.6 (glass "Liquid Glass - Regular - Medium") | px | - | {5908:6372} {5707:51032} |
| menu vertical padding | 10 top / 10 bottom | px | - | {5908:6481} |
| item | 206x40 (single line), 206x60 (with subtitle), pad 0/8/0/6, gap 6 (inner gap 8) | px | Menu Items | Menu Items {5854:8771}, {5908:6379} {5908:6381} |
| item text | symbol SF Pro 17 / 400 lh 20; checkmark SF Pro 17 / 590; shortcut glyphs SF Pro 15 / 510 lh 20 #8A8A8A are in a hidden layer {5856:26617} (hidden layer, reference only) | px | - | {5856:21181} {5856:23708} {5856:26617} |
| separator | 206x21 (line 190x1 with pad 10/8/10/8), colour #1A1A1A (dark mode node) | px | - | Separator {5855:5764}, {5908:6378} |
| section title | 206x29, pad 4/8/10/8, text SF Pro 13 / 510, lh 15, ls -0.08, colour #404040 | px | - | Section Title {5855:4982}, {5908:6385} |
| action tile row ("Control Group") | 238x56, pad 0/10/0/10, gap 6; tile 68.667x56, r 20, pad 6/4/6/4, gap 5, fill #121212 (dark), label SF Pro 12 / 510 lh 18, glyph SF Pro 13 / 400 | px | - | Control Group {5908:6373}, Action 1 {5908:6374}, Quick Action {5712:39056} |
| submenu open row | r 100, fill #121212 (dark), 190x40 | px | Open=True | Menu Items - Submenus {5856:13989} |
| context menu preview | content area r 30, sm 0.6, drop (x0,y0,blur32,#000000/0.2) | px | - | Content Area {548:48135} |
| context menu dim overlay | r 30, fill #000000/0.23 | colour | - | Context Menu - Dimming Overlay {128:76929} |
| edit menu | 232x44, r 100, pad 0/4/0/20 | px | - | Edit Menu {5713:47505} |
| menu indicator | 36x36 r 100, #EDEDED light / #121212 dark | px | - | _Menu Indicator {5831:53945} {5831:53947} |

### 1.13 Lists and rows (page "Lists")

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| row height | 52 (Regular), 68 (Tall); width 300 in kit, 402 full width; pad 0/16/0/16 | px | Height | Lists > Row {550:50627} {550:50515} |
| row title | SF Pro 17 / 400, lh 22, ls -0.43 (style Body/Regular) | px | - | Title {550:50635} |
| row separator | 1 high stroke #E6E6E6 light, #1A1A1A node in the Dark variant | colour | Mode | _Separator {5469:7925} {5469:7923} |
| row image | the row's own "Image" frames ({550:50631}, {550:50519}, 52x52 / 68x68) are hidden layers, values not used; component list images 30x30 rounded / 42x42 circle (Regular), 44x44 / 60x60 circle (Tall) | px | - | _Images/Regular {24:56947} {24:56644}; _Images/Tall {508:72804} {508:72808} |
| edit button | 22x22 circle, fill #0088FF | px | - | Edit Button {5532:29557} |
| button row | 300x52, pad 0/16/1/16 | px | Row - Button | {550:49759} |
| section header | 402x42 (Nested), 402x45 (Prominent), 402x48 (Extra Prominent), pad 10/16/10/16 | px | Type | Header {517:38061} {517:38055} {517:38048} |
| section header text | action SF Pro 15 / 400 #0088FF {5534:9690}; the Subtitle text (SF Pro 15 / 400, lh 20, ls -0.45, #3C3C43/0.6, {5533:16234}) is a hidden layer in this variant (hidden layer, shown for reference only) | px | - | {5534:9690} {5533:16234} |
| grouped section title | 300x39, pad 0/16/0/16 (bottom 9), SF Pro 17 / 590 colour #3C3C43/0.6 (style Body/Emphasized), background blur 100 | px | - | Section Title {50:56535} |
| grouped footer | 300x32, pad 8/16/6/16, SF Pro 13 / 400, lh 18, ls -0.08, colour #3C3C43/0.6 | px | - | Grouped Table Footer {35:55757} |
| swipe action | 60x44 (symbol), 84x44 (symbol + label), 60x68 (stacked), r 100, fill #0088FF, pad 12/8/12/8 (symbol) | px | - | _Swipe Actions {27:68008} {10472:44894} {27:68007} |
| row with swipe | 402x52 / 402x68, fill #F2F2F7 | px | - | Row with Swipe Actions {10472:44956} {550:50088} |
| index bar | 16x700 (iPhone), 30x700 (iPad), gap -2 / 9 | px | Device | Index Bar {48:56456} {48:56455} |
| grabber (reorder) | 34x25 | px | - | _Grabber {5533:12351} |

The kit has no "inset grouped" container with a radius as a separate component (see "Still missing").

### 1.14 iPadOS sidebar (page "Sidebars")

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| sidebar | 320x802, pad 32/10/10/10 (docked), 10/10/10/10 (floating window) | px | Floating Window | Sidebars > Sidebar {131:70868} {10464:33765} |
| background material | background blur 80 | px | Active=True | BG {10472:45235} |
| row | 320x44 (kit), r 100, sm 0.6, pad 0/8/0/10 / 0/8/0/30 / 0/8/0/50 (indent levels 0/1/2, +20 per level), gap 8 | px | Disclosable, Indent Level 0..2 | Sidebar Row {5660:50847} {5660:50843} {5660:50839} |
| section header | 260x54, pad 21/12/11/12 | px | - | _Section Header {5840:30053} |
| edit radio | 21x21 circle, stroke 1.5 #404040 (dark) / fill #0091FF selected / #FF4245 delete | px | Mode=Dark | _Sidebar - Edit Button {5660:37328} {5660:37329} {5660:37331} |
| trailing accessory | toggle 64x44, detail 54x44, checkmark 84x44 | px | - | _Sidebar - Trailing {5660:39602} {5660:39588} {5660:39590} |

### 1.15 Keyboards, Windows, others

Keyboard page (35 component sets) was fetched but not analysed: Toolbars and Tab Bars cover the "cheap" request. The "Windows" page (iPadOS windowing, 3 sets) was fetched but not analysed.

---

## 2. macOS 27

The macOS kit has a single control size for buttons, text fields, segmented control, stepper, search field and menus (the Medium column in toolbars), except where a `Size` variant exists: switch knob (Mini, Small, Medium, Large, XL), progress (Small/Medium/Large), toolbar items (Medium, XL), sidebar (Small, Medium, Large). There is no mini/small/regular/large/extra-large set for push buttons in this file.

### 2.1 Buttons (page "Buttons")

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| push button | 67x24 (label "Label" hugging 35x16), r 6, sm 0.6, pad 0/16/0/16 | px | all Styles, Context=Content Area | Buttons > Buttons {4341:2509} {4341:2497} |
| styles | Bordered, Bordered - Tinted, Bordered - Destructive, Bordered - Prominent (Default), Bordered - Prominent (Default) Destructive, Borderless | - | - | Buttons set property `Style` |
| fill bordered | #000000/0.08 | colour | Bordered, Light | BG {4341:2510} |
| fill prominent default | accent #0088FF | colour | - | (blue seen on Alert primary button {121:11171}) |
| fill prominent destructive | #FF383C | colour | - | Tint {4339:2964} |
| tinted / destructive bg | BG at opacity 0.2 | opacity | - | {4341:2506} {4341:2503} |
| label | SF Pro 13 / 510, lh 16, ls 0, colour #000000/0.85 (white on prominent) | px | - | Label {4341:3309} |
| arrow button | 24x24, r 1000, sm 0.6 | px | - | Arrow Buttons {483:5563} |
| pop-up button | 100x24 (with label), r 6, pad 0/0/0/12, gap 8; icon only 24x24 r 100 | px | Show Label | Pop-up and Pull-down Buttons > Pop-Up Button {218:4517} {4356:7761} |
| pulldown button | 100x24, r 6, pad 0/0/0/12, gap 8 | px | - | Pulldown Button {202:2948} |
| disclosure button | 24x24, r 6 | px | - | Disclosure Controls > Disclosure Button {4346:6468} |

### 2.2 Switch, checkbox, radio (page "Toggles")

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| switch (Medium, component default) | 54x24, r 1000, sm 0.6; knob 32x20, fill #FFFFFF, drop (x0,y3,blur36,#000000/0.05) | px | Selection=On | Toggles - Switches {474:1356}, Knob {4348:11318} |
| switch track on | #0088FF (off: see "Still missing") | colour | - | Track {474:1357} |
| switch sizes (knob component box) | Mini 36x16, Small 44x20, Medium 54x24, Large 64x28, XL 80x36, all r 100 | px | Size | Toggles > _Knob {4348:11337} {4348:11331} {4348:11313} {4348:11319} {4348:11321} |
| switch pressed | knob 50x31 (instance), track gets #000000/0.08 overlay | px | State=Clicked | {475:543} {474:1342}; "_Knob Clicked" {4348:11417} 58x38 |
| checkbox | 16x16, r 5.5, sm 0.6; checkmark glyph 9.31x8.93, fill #FFFFFF | px | State=Selected | _Glyphs - Checkboxes {4348:8303} |
| radio | 16x16, r 100; selected dot 4.8x4.8 (#000000/0.7 in Light mode node) | px | State=Selected | _Glyphs - Radio Buttons {4348:8291} |
| checkbox / radio row | 54x16, gap 3 (glyph + label) | px | - | Toggles - Checkboxes {497:3766}, Radio Buttons {497:3186} |

### 2.3 Slider, dial (page "Sliders and Dials")

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| slider | 100x24 (kit, stretches); track 6 high | px | - | Sliders and Dials > Slider {531:11720}; _Track Unfilled {512:3071} (50x6) |
| ticked knob | 1x20 line (idle), clicked 25x20 r 100 | px | Style=Ticked | _Knob {525:15401}, _Knob - Clicked - Ticked {4350:10342} |
| non-ticked clicked knob | 25x20 r 100 | px | - | {4352:10356} |
| dial | 24x24, r 100, pad 3/0/0/0 | px | - | Dial (Circular Slider) {4350:9305} |
| midline marker | 20x20, #BFBFBF active / #000000/0.25 inactive light | px | - | _Slider Midline {4352:16480} {4352:16476} |

### 2.4 Stepper (page "Steppers")

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| stepper | 20x24, r 6, sm 0.6; halves 20x12 fill #000000/0.04; separator 14x1 #000000/0.06; chevrons SF Pro 12 / 510 colour #000000/0.25 | px | State=Disabled | Steppers > Stepper/No Field {121:12080} |
| stepper inside field | 62x24 | px | - | Stepper/Inside Field {540:1658} |
| stepper outside field | 66x24, gap 4 | px | - | Stepper/Outside Field {540:4696} |

### 2.5 Segmented control (page "Segmented Controls")

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| control | 267x24 for 5 segments, r 6, sm 0.6, gap -1; track fill #000000/0.08 (BG) | px | Selectable=False | Segmented Controls > Segmented Control {498:5499} |
| segment | 54.2x24 (5) / 56x20 (component), pad 0/10/0/10 | px | - | Segment {498:5501}, _Segment - Selectable {498:11551} |
| separator | 1x14, #000000/0.25 | px | - | _Separator {4346:9184} |
| toolbar segmented control | 121x24 (pad 2/2/2/2) Medium; 145x36 (pad 4/4/4/4) XL | px | Size | Toolbars > Segmented Control {4363:11700} {4363:11710} |

### 2.6 Text field, search field, combo box

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| text field | 120x24 (stretches), r 6, pad 0/8/0/8; fill #FFFFFF/0.5 with 1 px outer ring (drop spread 1, #000000/0.04) | px | State=Disabled | Text Fields > Text Field {479:5650}, Fill {479:5520} |
| text | SF Pro 13 / 510, lh 16, ls 0, colour #000000/0.85 | px | - | Placeholder {479:5663} |
| focus ring | 3.5 outer spread + 1 inner spread, #0088FF, node opacity 0.5, r 6 | px | State=Focused | Focus Ring {479:5653} (inside Text Field Focused {479:5652}) |
| search field | 120x24, r 100 (capsule), pad 0/8/0/8, gap 2, fill #FFFFFF, ring #000000/0.08 spread 1 | px | State=Disabled | Search Fields > Search Field {480:761}, Border {479:5484} |
| search glyphs | magnifier and clear 16x15, SF Pro Rounded 13 / 500; clear colour #000000/0.5 | px | - | {480:1028} {480:1040} |
| combo box | 100x24, pad 2/2/2/0 | px | - | Combo Boxes > Combo Box {510:8680} |
| toolbar search | 130x24 (Medium, pad 0/6/0/6 gap 4), 130x36 (XL, pad 0/10/0/10 gap 6), r 100 | px | Size | Toolbars > Search {4363:12284} {4363:12315} |

### 2.7 Progress (page "Progress Indicators")

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| linear bar thickness | 6 (Small), 10 (Medium); r 100, stroke 0.5 #000000/0.07; width 100 in kit | px | Size | Linear - Determinate {4347:9818} {4347:9803}; Linear - Indeterminate {488:443} {488:331} |
| spinner | 16 (Small), 32 (Large), node opacity 0.55 | px | Size | Circular - Indeterminate {4349:11607} {4349:11627} |
| circular determinate | 16 / 32 | px | Size | Circular - Determinate {4349:11010} {4349:10998} |

### 2.8 Toolbar, title bar, window chrome (pages "Toolbars", "Windows")

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| window radius | 16, sm 0.6 | px | Windows - Composed, Window BG | Windows > Windows - Composed {4364:26642}, Window BG {585:3372} |
| utility panel radius | 15, sm 0.6, drop (x0,y5,blur20,#000000/0.3) | px | - | Utility Panel {585:3375} |
| window shadow active (light) | drop (x0,y18,blur54,#000000/0.3) + drop (x0,y0,blur1,#000000/0.8) | px | Mode=Light, Active=True | Window BG {585:3372} |
| window shadow inactive (light) | drop (x0,y7,blur21,#000000/0.2) + (x0,y0,blur1,#000000/0.8) | px | Active=False | {4376:59034} |
| window shadow active (dark) | drop (x0,y18,blur54,#000000/0.57) + (x0,y0,blur1,#000000/0.8); stroke 1 #FFFFFF/0.2; fill #1E1E1E | px | Mode=Dark | {683:16443} |
| window shadow inactive (dark) | drop (x0,y7,blur21,#000000/0.35) + (x0,y0,blur1,#000000/0.8); stroke #FFFFFF/0.2 | px | - | {4376:59033} |
| window fill | #FFFFFF light, #1E1E1E dark | colour | - | same |
| title bar | 600x31, pad 8/8/8/8, gap 16 (over a hard scroll-edge 600x75) | px | Expanded Toolbar + Title + Sidebar | Windows - Composed > Title Bar {4364:26648} |
| toolbar row | 600x44 = 36 (XL items) + 8 bottom padding; pad 0/8/8/8, gap 8 | px | - | Toolbar {4364:26651} |
| toolbar item sizes | Medium: button 24x24 (pad 2), group 72x24, segmented 121x24, search 130x24, pull-down 39x24, pop-up 57x24; XL: button 36x36 (pad 4), group 100x36, segmented 145x36, search 130x36, pull-down 50x36, pop-up 63x36 | px | Size | Toolbars > Button {4363:11820} {4363:11823}; Button Group {4363:11447} {4363:11453}; Pull Down {4363:12008} {4363:12016}; Pop-Up {4363:11912} {4363:11916} |
| toolbar bar button inner | 24x20 r 100 pad 3/6/3/6 (Medium), 32x28 r 100 pad 0/4/0/4 (XL); selected fill #E6E6E6 light, #141414 dark | px | - | _Buttons/Medium {641:1754}, _Buttons/XL {598:13337} |
| toolbar separator | 3x16 (Medium), 3x20 (XL), pad 0/1/0/1 | px | - | _Separator {4358:14916} {4358:14920} |
| traffic lights | three 14x14 circles at x offsets 0 / 23 / 46 (gap 9), row 68x14 = 3x14 + 2x9 + paddingRight 8 (the 8 is on the right, not left); Utility variant 44x10 gap 7 | px | Standard / Utility | Window Controls/Standard {4365:36385}, /Utility {488:17662} |
| traffic lights in sidebar window | header row pad 0/8/0/19 (Default toolbar style, 200x52 component {4358:9373}) or 0/8/0/12 (Compact, 200x52 {4358:9902}), gap 30, vertically centred; instance "Stoplights and Disclosure" in the composed window is 240x52 {4358:10146} | px | Toolbar Style | Sidebars > Window Controls {4358:9373} {4358:9902}; instance {4358:10146} |
| window title | 111x30, gap 3 (with sidebar False) | px | - | Window Titles/Window {177:11506} |
| utility panel tab bar | 220x30; tab 44x30 r 6 | px | - | Toolbars > Utility Panel Tab Bar {204:9979}, {4358:16953} |
| content area padding | 20/20/20/20 (the scrollbar instance {4364:26660}, 12x319, is a hidden layer here; the 12 wide figure comes from the Scrollbar page) | px | - | Content Area {4364:26659} |
| dialog | Small 390x318, Large 1000x448, r 16, same shadow as window | px | - | Dialogs > Small {171:9049}, Large {174:9424} |
| sheet | 300x300 (kit), r 16, sm 0.6, shadows as window | px | Mode | Sheets > Sheet {121:11423} {4358:15436} |
| sheet overlay | r 26, fill #000000/0.2 | px | - | Dialogs > Overlay {682:4331} |

### 2.9 Sidebar (page "Sidebars")

| Property | Value | Unit | Variant | Provenance |
|---|---|---|---|---|
| sidebar width | 240 (composed window), 240x560 (Sidebars - Composed) | px | Size | Windows - Composed > Left Pane {4364:26643}; Sidebars - Composed {657:3895} |
| list inset | pad 0/14/0/14 (Items slot), bottom 10 | px | - | Items {4358:5933}, Sidebar {4398:30553} |
| row height | Small 24, Medium 32, Large 36 (item box 270 wide incl. indent) | px | Size | Sidebars > Item {4376:58643} {4376:58627} {4376:58611} |
| row radius | Large 8, Medium 5, Small 5, sm 0.6 | px | Size | same |
| row padding | pad 0/2/0/ (48 at Level 4), gap 4; indent +12 per level (36 at Level 3, 48 at Level 4) | px | Level | {4376:58611} {4376:58659} |
| row selection fill | #F2F2F2 active, #FBFBFB inactive (light); #0D0D0D / #070707 (dark); r 8 | colour | Active | _Selection {4356:15306} {4377:59883} {4356:15308} {4377:59882} |
| section header | Small 210x19 first / 210x34 other (pad 15/0/5/4); Medium 210x22 first / 210x39 other (pad 17/0/8/4) | px | Size, First Section | Section Header {4358:7972} {4365:36689} {4358:7976} {4365:36694} |
| detail text box | 31x14 (Small), 37x16 (Medium), 42x20 (Large) | px | Size | _Detail {4356:15071} {4358:2542} {4358:2552} |
| leading icon/label box | 80x16 (Medium), 80x20 (Large), r 8 | px | Size | _Leading {4377:59537} {4377:59529} |
| text | SF Pro 13 / 510, lh 16 (Medium); disclosure chevron SF Pro 11 / 700 | px | - | {4377:59606} {I4376:58629;121:11477} |
| sidebar background | background blur 80 (BG) plus layers "Luminosity" (fill #EDF4FA, background blur 120, node opacity 0.97) and "Saturation" (fill #808080, blend SATURATION, opacity 0.85) | px | Active=True | BG {4361:22112}, Luminosity {4361:22105}, Saturation {4361:22106} |

### 2.10 Menus, popovers, alerts, tooltips, tables

| Component | Property | Value | Unit | Provenance |
|---|---|---|---|---|
| Menu | frame | 244x284, pad 5/12/5/12 (items 220 wide), r 12, sm 0.6 | px | Menus > Menu {483:8811}, BG {4353:2522} |
| Menu | item | 24 high (kit width 160 / 220), hover radius 8, sm 0.6, hover fill #E6E6E6 (light) | px | Menu Items {685:23678}, BG {685:23679} |
| Menu | item text | SF Pro 13 / 510, lh 15.514, colour #1A1A1A; submenu chevron SF Pro 13 / 700; header SF Pro 13 / 700 colour #727272 | px | {4354:3097} {685:23683} {4353:3149} |
| Menu | separator | 11 high, 1 px line #E6E6E6 (dark node) | px | Separators {4353:3152} |
| Menu | header | 25 high, pad 5/0/4/0; inset 20 leading | px | Headers {4355:2180} {4353:3148} |
| Menu | shadow | drop (x0,y8,blur48,#000000/0.25) (light), (x0,y8,blur48,#000000/0.45) (dark) | px | Menu Background {4353:2522} {4353:2563} |
| Popover | corner radius | 20, sm 0.6 (body), shadow (x0,y8,blur15,spread6,#000000/0.18) + (x0,y2,blur4,#000000/0.15), background blur 81.548, stroke 0.5 #000000/0.06; Edge variants with r 10 | px | Popovers > Popover {4336:13293} Body {4336:13295} |
| Popover | arrow ("Cartouche") | 39.01x30.5 | px | {4336:13296} |
| Alert | width / radius | 260, root r 10 sm 0.6 (glass fill frame r 34), pad 20/16/16/16, gap 14 | px | Alerts > Alert {121:11254} {121:11240} |
| Alert | icon | 64x64 in 228x64 row; the "Icon" row {152:9717} is a hidden layer in this variant (hidden layer) | px | Icon {495:4743} |
| Alert | title / description | SF Pro 13 / 700 lh 16 / SF Pro 11 / 400 lh 14, colour #000000/0.85 | px | {152:9962} {152:9963} |
| Alert | buttons | 228x28 (stacked) or 160x28 (side by side kit), r 100, pad 0/8/0/8, gap 6; Primary #0088FF, Secondary #E6E6E6, Destructive fill #F52F32 at 0.23 | px | Alert buttons {493:2994} {493:2995} {493:2996}; _Buttons {121:11171} {121:11173} {493:2826} |
| Tooltip | box | 49x18 (text "Tooltip" 37x13), pad 3/6/2/6, background blur 20, stroke 0.6, shadow (x0,y2,blur8,#000000/0.2) + (x0,y0,blur2,#000000/0.4); text SF Pro 11 / 510 lh 13 | px | Tooltips > Tooltip {0:2793}, _Text {4331:12216} |
| Table | row | 20 high; outline indent +15 per level | px | Lists and Tables > Table Rows {4356:11774} {4356:12190} {4356:12203} |
| Table | column header | 28 high (Column Header component, pad 4/0/5/0), 19 high (_Column Headers variant) | px | Column Header {4356:13469}, _Column Headers {233:3891} |
| Table | selected row (active) | fill #0165E2; inactive #000000/0.14; alternating #000000/0.05; r 8, sm 0.6 | colour | _BG {4356:10150} {4356:10152} {4356:10153} |
| Group box | 200x200 kit, r 12, sm 0.6, fill #000000/0.03 at node opacity 0.5 | px | Group Boxes > Group Box {121:11265} |
| Scrollbar | vertical track 12 wide; thumb 6 wide, r 1000, fill #000000/0.5 (light) | px | Scrollbar > Scrollbar - Vertical {497:6518}, Thumb {497:6519} |
| Menu bar | items 24 high, r 4, sm 0.6: menu item 47x24 pad 4/9/4/9 {121:13188}; App name 90x24 pad 4/9/4/11 (pad-left 11) {121:13179}; Apple menu 33x24 {121:13170}; bar 1008x45 over wallpaper | px | Menu Bar and Dock > _Menu Bar/Menu Item {121:13188}, /App Name {121:13179}, /Apple Menu {121:13170}, Menu Bar {121:13197} |
| Dock | 1152x55 with 36x47 icon slot (kit scale) | px | Dock {4355:8234}, Dock Icon {121:13165} |

---

## 3. Colours

All values are sRGB hex as the API resolves them for the mode shown; `/a` is alpha. Order light / dark where both exist. Increased contrast: the kit provides no separate increased-contrast colour values (see "Still missing"); only the materials page has "IC - Light" / "IC - Dark" mode names.

### 3.1 System colours (identical on iOS and macOS pages)

Provenance: iOS "Colors > Colors {0:2049}"; mac "Colors > Accents {485:9769}". Pairs are Light / Dark.

| Colour | Light | Dark | mac "Vibrant" light | mac "Vibrant" dark |
|---|---|---|---|---|
| Red | #FF383C | #FF4245 | #F52F32 | #FF4747 |
| Orange | #FF8D28 | #FF9230 | #F58625 | #FF9E33 |
| Yellow | #FFCC00 | #FFD600 | #F5C200 | #FFE014 |
| Green | #34C759 | #30D158 | #26BF4D | #3BDB63 |
| Mint | #00C8B3 | #00DAC3 | #00BDA9 | #2DE0CD |
| Teal | #00C3D0 | #00D2E0 | #00B3BF | #2DD7E0 |
| Cyan | #00C0E8 | #3CD3FE | #00ABCF | #47D8FC |
| Blue (accent) | #0088FF | #0091FF | #0078F0 | #0A99FF |
| Indigo | #6155F5 | #6D7CFF | #5C50E6 | #7163FF |
| Purple | #CB30E0 | #DB34F2 | #B72BC9 | #E647FC |
| Pink | #FF2D55 | #FF375F | #F5234B | #FF4169 |
| Brown | #AC7F5E | #B78A66 | #9E7354 | #C29672 |
| Gray (mac) | #8E8E93 | #98989F | - | - |

mac vibrant values from "Accents - Vibrant {485:9770}" (the order inside that row is: placeholder grey, dark value, placeholder grey, light value).

### 3.2 iOS grays (page Colors > Colors {0:2049}, group "Grays")

| Name | Light | Dark |
|---|---|---|
| Black | #000000 | #000000 |
| Gray | #8E8E93 | #8E8E93 |
| Gray 2 | #AEAEB2 | #636366 |
| Gray 3 | #C7C7CC | #48484A |
| Gray 4 | #D1D1D6 | #3A3A3C |
| Gray 5 | #E5E5EA | #2C2C2E |
| Gray 6 | #F2F2F7 | #1C1C1E |
| White | #FFFFFF | #FFFFFF |

### 3.3 iOS semantic colours

Provenance: iOS Colors page instances "Swatch Grid" / "Swatches" {5532:7801} Backgrounds, {5532:8370} Grouped Backgrounds, {5532:8406} Labels, {5532:8478} Separators. "Dark - Base" = base level, "Dark - Elevated" = elevated level (labels have the same values in both).

| Role | Light | Dark base | Dark elevated |
|---|---|---|---|
| background primary | #FFFFFF | #000000 | #1C1C1E |
| background secondary | #F2F2F7 | #1C1C1E | #2C2C2E |
| background tertiary | #FFFFFF | #2C2C2E | #3A3A3C |
| grouped background primary | #F2F2F7 | #000000 | #1C1C1E |
| grouped background secondary | #FFFFFF | #1C1C1E | #2C2C2E |
| grouped background tertiary | #F2F2F7 | #2C2C2E | #3A3A3C |
| label primary | #000000 | #FFFFFF | #FFFFFF |
| label secondary | #3C3C43/0.6 | - | #EBEBF5/0.7 |
| label tertiary | #3C3C43/0.3 | - | #EBEBF5/0.3 |
| label quaternary | #3C3C43/0.18 | - | #EBEBF5/0.16 |
| separator opaque | #C6C6C8 | - | #38383A |
| separator non-opaque | #000000/0.12 | - | #FFFFFF/0.17 |

Dark values in rows marked "-" were not exposed as separate non-placeholder values (the Dark base row for labels and separators holds the placeholder #FF4245).

Fill colours seen resolved on components (style names from the file's styles): Fills/Tertiary light #767680/0.12, dark #767680/0.24; Secondary fill #787880/0.16 (light) / #787880/0.32 (dark) seen in text-field and search backgrounds; Quaternary-like #747480/0.08 on disabled stepper / glass small button. The Fills swatch row {5532:8407} holds only placeholders, so Primary and Quaternary fills are not read from it. Vibrant labels: Light Primary #000000, Dark Primary #FFFFFF, Dark Secondary #FFFFFF/0.6, Tertiary #FFFFFF/0.25, Quaternary #FFFFFF/0.15; Vibrant fills Dark Primary #FFFFFF/0.2, Tertiary #FFFFFF/0.07; Light Primary #000000/0.2, Secondary #000000/0.12, Tertiary #000000/0.07 (styles "Vibrant Labels/..." and "Vibrant Fills/..." on iOS Colors page, seen on component nodes).

### 3.4 macOS semantic colours (page Colors > Colors {0:765})

| Role | Light | Dark | Provenance |
|---|---|---|---|
| text primary | #1A1A1A | #F5F5F5 | Frame 2 {486:10236} |
| text secondary | #727272 | #8A8A8A | same |
| text tertiary | #BFBFBF | #404040 | same |
| text quaternary | #D9D9D9 | #262626 | same |
| text quinary | #E6E6E6 | #111111 | same |
| text vibrant primary | #000000/0.85 | #FFFFFF/0.85 | Frame 1 {486:10164} |
| text vibrant secondary | #000000/0.5 | #FFFFFF/0.55 | same |
| text vibrant tertiary | #000000/0.25 | #FFFFFF/0.25 | same |
| text vibrant quaternary | #000000/0.1 | #FFFFFF/0.1 | same |
| text vibrant quinary | #000000/0.05 | #FFFFFF/0.05 | same |
| text vibrant "seximal" | #000000/0.03 | #FFFFFF/0.03 | same |
| fill primary | #000000/0.1 | #FFFFFF/0.1 | Fills {486:10039} |
| fill secondary | #000000/0.08 | #FFFFFF/0.08 | same |
| fill tertiary | #000000/0.05 | #FFFFFF/0.05 | same |
| fill quaternary | #000000/0.03 | #FFFFFF/0.03 | same |
| fill quinary | #000000/0.02 | #FFFFFF/0.02 | same |
| fill vibrant (light solid / dark solid) | primary #D9D9D9 / #242424, secondary #D9D9D9 / #141414, tertiary #F2F2F2 / #0D0D0D, quaternary #F7F7F7 / #090909, quinary #FBFBFB / #070707 | | Fills - Vibrant {486:10038} |
| window fill | #FFFFFF | #1E1E1E | Window BG {585:3372} {683:16443} |
| table selected row | #0165E2 | - | _BG {4356:10150} |

---

## 4. Glass and materials

### 4.1 Raw GLASS effect object (the real field names)

The API reports the Figma "Liquid Glass" effect with **only two fields**: `type` and `visible`. No refraction, depth, dispersion, frost, light angle or intensity values are exposed. Verbatim (iOS Materials > Glass Effect {10411:18700}, mac Materials > Glass Effect {I483:9320;4311:12242}):

```
{"type": "GLASS", "visible": true}
```

Effect type counts in the fetched pages: iOS GLASS 608, BACKGROUND_BLUR 251, DROP_SHADOW 2731, INNER_SHADOW 1852, LAYER_BLUR 13; mac GLASS 417, BACKGROUND_BLUR 166, DROP_SHADOW 2255, INNER_SHADOW 2801, LAYER_BLUR 159.

Other effect field names, verbatim keys: `BACKGROUND_BLUR` has `blurType` ("NORMAL" or "PROGRESSIVE"), `radius`, `startRadius`, `startOffset`, `endOffset`, `boundVariables`, `visible`; `DROP_SHADOW`/`INNER_SHADOW` have `color`, `offset`, `radius` (the blur), `spread`, `blendMode`, `showShadowBehindNode` (drop only), `visible`, `boundVariables`; `LAYER_BLUR` has `radius`.

### 4.2 How glass is built in the kit (frame stack, raw numbers)

The glass look is a stack of two sibling frames per surface, "Fill + Shadow" below and "Glass Effect" above; every parameter that exists is in these frames.

| Surface | Layer | Fills | Effects | Provenance |
|---|---|---|---|---|
| Small/button glass (tab bar capsule, button, search) | "Fill + Shadow" r 1000 | #000000/0.25; #FFFFFF/0.25; #444444/0.6 LINEAR_DODGE; #F8F8F8/0.2 LUMINOSITY | drop (0,8,blur15,spread0,#000000/0.02); drop (0,0,blur0,spread0.5,#E8E8E8); drop (-1.25,0,blur0,spread-0.75,#D0D0D0); drop (1.25,0,blur0,spread-0.75,#D0D0D0) | Tab Bars > BG {I10508:1546;10411:17582} |
| Small/button glass | "Glass Effect" r 1000 | none | GLASS; inner (0,40,blur30,spread-40,#E6E6E6); inner (0,-40,blur10,spread-40,#282828); inner (0,40,blur10,spread-40,#282828) | {I10508:1546;10411:17583} |
| Search capsule (dark variant) | "Glass Effect" | none | GLASS; inner (0,40,30,-40,#E6E6E6); inner (0,-40,10,-40,#1A1A1A); inner (0,40,10,-40,#1A1A1A) | Toolbars > _Search - 44pt BG {I6491:22114;10411:18288} |
| Large glass "Regular - Medium" (menus, alerts, action sheets, context menu), Light | "Fill + Shadow" r 34 | #FFFFFF/0.7 LIGHTEN; #BFBFBF/0.1 DARKEN | drop (0,8,blur48,spread0,#000000/0.25); drop (0,0,0,0.5,#DBDBDB); drop (-1.25,0,0,-0.75,#DBDBDB); drop (1.25,0,0,-0.75,#DBDBDB) | Materials > Liquid Glass - Regular - Medium {10411:18581} |
| Large glass, Light | "Glass Effect" r 34 | #FFFFFF MULTIPLY | GLASS; inner (0,-40,blur10,spread-40,#282828); inner (0,40,blur10,spread-40,#282828) | {10411:18582} |
| Large glass, Dark menu | "Glass Effect" r 34 | #FFFFFF MULTIPLY | GLASS; inner (0,-40,10,-40,#1A1A1A); inner (0,40,10,-40,#1A1A1A) | Menus > Menu {I5908:6372;10411:18671} |
| Clear glass | "Fill + Shadow" r 23 | #101010 LINEAR_DODGE; #FFFFFF/0.04 LUMINOSITY | drop (0,8,15,0,#000000/0.02); drop (0,0,0,0.5,#CCCCCC); drop (-1.25,0,0,-0.75,#D0D0D0); drop (1.25,0,0,-0.75,#D0D0D0) | Materials > Liquid Glass - Clear {10465:43089} |
| Clear glass | "Glass Effect" r 23 | none | GLASS; inner (0,40,30,-40,#E6E6E6); inner (0,-40,10,-40,#282828); inner (0,40,10,-40,#282828) | {10465:43090} |
| Switch/slider knob while pressed | "Glass Effect" 60x40 | #FFFFFF/0.09 (stroke #CCCCCC 0.5 LINEAR_BURN) | GLASS; inner (0,40,30,-40,#E6E6E6); inner (0,-40,10,-40,#282828); inner (0,40,10,-40,#282828) (slider variant: first inner is (0,15,25,-10,#E5E5E5), third #404040) | Toggles {10456:1593}; Sliders _Knob - Pressed {10456:2980} |
| Calendar popup | "Fill + Shadow" r 13 / "Glass Effect" r 13 | same as Large glass Light | same as Large glass Light | Date and time - Pickers > Material {I533:16442;10411:18691} |
| macOS menu | "Fill + Shadow" r 12 | #D9D9D9/0.55 LUMINOSITY; #D9D9D9/0.4 | drop (0,8,48,0,#000000/0.25) + 3 edge drops (same as above) | Menus > Menu > BG {I488:1829;4353:2522} |
| macOS menu | "Glass Effect" r 12 | #FFFFFF MULTIPLY | GLASS; inner (0,0,blur0,spread0.5,#262626); inner (0,-40,10,-40,#0D0D0D); inner (0,40,10,-40,#0D0D0D) | {4353:2523} |
| macOS menu, Dark | "Fill + Shadow" r 12 | #FFFFFF/0.2 OVERLAY; #404040/0.8 LUMINOSITY | drop (0,8,48,0,#000000/0.45); edge drops #A6A6A6 | Menu Background {4353:2563} |
| macOS menu, Dark | "Glass Effect" r 12 | #FFFFFF MULTIPLY | GLASS; inner (0,0,blur0.5,spread0.5,#404040); inner (0,-40,10,-40,#0D0D0D); inner (0,40,10,-40,#0D0D0D) | {4353:2564} |
| macOS alert | "Fill + Shadow" r 34 | #FFFFFF/0.7 LIGHTEN; #BFBFBF/0.1 DARKEN | drop (0,18,blur48,0,#000000/0.25) + edge drops #DBDBDB | Alerts > Alert > BG {I494:3080;4311:12662} |
| macOS popover | Glass Effect (boolean group) | #FFFFFF MULTIPLY | GLASS; inner COLOR_DODGE (0,-1,blur1,0,#333333); inner LINEAR_DODGE (0,1,blur1,0,#333333) | Popovers > Popover {4336:13373} |
| macOS popover | Fill + Shadow (boolean group), cartouche arrow fill #7ACE6E at node opacity 0.5 {4336:13296} | #1A1A1A/0.5 LUMINOSITY (x2); #1A1A1A LIGHTEN | drop NORMAL (0,8,blur48,#000000/0.45); drop LINEAR_BURN (0,0.5,0,#CCCCCC), (0,-0.5,0,#CCCCCC), (-0.5,0,0,spread-0.75,#A6A6A6), (0.5,0,0,spread-0.75,#A6A6A6) | {4336:13294} |
| Glass small, inactive state ("Liquid Glass - Regular - Small") | root r 100, sm 1 | #767680/0.24 dark, #747480/0.08 light | drop (0,0,0,spread0.5,#E6E6E6 dark / #EBEBEB light) | Materials {10472:45026} {10472:45029} |

Blend modes appear verbatim as `LIGHTEN`, `DARKEN`, `LUMINOSITY`, `LINEAR_DODGE`, `MULTIPLY`, `OVERLAY`, `LINEAR_BURN`, `SATURATION`.

### 4.2b Blend mode of every effect in the rows above (added in verification)

The effect rows above list geometry and colour only. The `blendMode` field of each effect, read from the same nodes:

| Layer (node id) | Effect blend modes in listed order |
|---|---|
| Fill + Shadow, small glass {I10508:1546;10411:17582} | drop (0,8,15) NORMAL; the three edge drops (0,0,0,0.5), (-1.25,0,0,-0.75), (1.25,0,0,-0.75) LINEAR_BURN |
| Glass Effect, small glass / search / clear / knob {I10508:1546;10411:17583} {I6491:22114;10411:18288} {10465:43090} {10456:1593} | GLASS; inner (0,40,30,-40) LINEAR_BURN; inner (0,-40,10,-40) LINEAR_DODGE; inner (0,40,10,-40) LINEAR_DODGE |
| Glass Effect, slider pressed knob {10456:2980} | GLASS; inner (0,15,25,-10) LINEAR_BURN; the other two inners LINEAR_DODGE |
| Fill + Shadow, Large glass / clear {10411:18581} {10465:43089} | drop (0,8,48 or 15) NORMAL; three edge drops LINEAR_BURN |
| Glass Effect, Large glass / menu / alert / action sheet / calendar {10411:18582} {I5908:6372;10411:18671} {I533:16442;10411:18691} | GLASS; both inner (0,-40,10,-40) and (0,40,10,-40) LINEAR_DODGE |
| Knob specular {10456:1594} | both inner shadows LINEAR_DODGE |
| Knob idle {5437:1568}, selected segment {10456:16912} | drops NORMAL |
| Knob pressed shadow {10456:1592} | LAYER_BLUR 6 (no blend mode) |
| Inactive small glass {10472:45026} {10472:45029} | drop spread 0.5 LINEAR_BURN |
| macOS menu Fill + Shadow {4353:2522} {4353:2563}; macOS alert {I494:3080;4311:12662} | drop (0,8 or 18,48) NORMAL; three edge drops LINEAR_BURN |
| macOS menu Glass Effect {4353:2523} {4353:2564} | GLASS; inner (0,0,0 or 0.5,spread 0.5) LINEAR_DODGE; inner (0,-40,10,-40) and (0,40,10,-40) LINEAR_DODGE |
| macOS popover Body {4336:13295} | drops and inner shadow NORMAL |
| macOS window / sheet shadows {585:3372} {683:16443}; iOS sheet {10525:1640} {5719:30145}; tooltip {0:2793}; menu bar item {10465:36246}; context preview {548:48135}; macOS text/search ring {479:5520} {479:5484} | all NORMAL |
| macOS traffic light {4365:36386} | inner (0,17,4,-10,#FFFFFF/0.15) OVERLAY; inner (0,-1.25,0.5,-1) and (0,1.25,0.5,-1) LINEAR_DODGE |

Where a row in sections 1.2, 1.3 and 2.x lists drop or inner shadows without a mode, this table applies.

### 4.3 Blur materials (iOS page "Materials", set "_Materials/Mode Options" {510:78330})

All are `BACKGROUND_BLUR` plus fills. Radius 100 unless noted.

| Style | Light fills | Light blur | Dark fills | Dark blur |
|---|---|---|---|---|
| Ultrathin | #FFFFFF/0.07; #FFFFFF/0.03 COLOR_DODGE {510:78329} | 100 | #000000/0.02 {510:78347} | 100 |
| Thin | #FFFFFF/0.05; #FFFFFF/0.4 COLOR_DODGE {510:78331} | 100 | #000000/0.26 {510:78345} | 100 |
| Regular | #FFFFFF/0.25 LINEAR_DODGE; #FFFFFF/0.6 COLOR_DODGE {510:78333} | 100 | #000000/0.41 {510:78343} | 100 |
| Thick | #FFFFFF/0.34 LINEAR_DODGE; #FFFFFF/0.84 COLOR_DODGE {510:78335} | 100 | #000000/0.6 {510:78341} | 100 |
| Chrome | #FFFFFF/0.75 HARD_LIGHT {510:78337} | 50 | #1C1C1C/0.9; #7C7C7C OVERLAY {510:78339} | 100 |

The same values exist for modes "IC - Light" / "IC - Dark" (ids 3095:22065 .. 3095:22074). The values equal the non-IC ones in this kit (same fills and radii in the listing), i.e. no extra contrast change is encoded.

Other:

| Surface | Value | Provenance |
|---|---|---|
| Scroll edge effect, soft | background blur `blurType` PROGRESSIVE, radius 10, startRadius 0, start offset (0.5,0 or 1), end offset (0.5,1 or 0) | Materials > Scroll Edge Effect - Soft {5661:26968} {5661:26964} |
| Scroll edge effect, hard | background blur NORMAL radius 6; light fill #FFFFFF/0.85 stroke #000000/0.05 1 px; dark fill #000000/0.55 stroke #000000/0.1 | {5661:26984} {10509:2668} |
| iOS list section title | background blur 100 | Lists > Section Title {50:56535} |
| iPad popover | background blur 130 plus Thick material | {61:65449} |
| macOS sidebar | background blur 80; luminosity layer (#EDF4FA, blur 120, opacity 0.97); saturation layer (#808080 SATURATION, opacity 0.85) | Sidebars > BG {4361:22112} |
| macOS popover body | background blur 81.548 | Popover Body {4336:13295} |
| macOS tooltip | background blur 20 | Tooltip {0:2793} |
| macOS title bar | hard scroll-edge fill #FFFFFF/0.85, blur 6 | Title Bar {4364:26647} |
| Dim overlays | sheet overlay #000000/0.2; context menu dim #000000/0.23; alert overlay (iOS) #29293A/0.23 | see 1.11, 1.12 |

---

## 5. Type styles in the kit

All "SF Pro" (family name as the file reports it), plus "SF Pro Rounded" (macOS search glyphs; iOS status-bar "Time"), "SF Compact" (1095 text nodes) and "SF Compact Rounded" (15) on the iOS Keyboards page, and "SF Compact Rounded" (24) on the iOS System page. One macOS style, "Title 2/Emphasized", is reported as family "Inter" 17/700 on only the 12 "Title2" sample nodes (e.g. {0:1553}) with no PostScript name: **unreliable**, probably a missing-font fallback; its weight 700 is doubtful. Format: size / weight, line height, letter spacing.

### 5.1 iOS (Text Styles page; style names from file)

| Style | Regular | Emphasized |
|---|---|---|
| Large Title | 34 / 400, lh 41, ls 0.4 | 34 / 700, lh 41, ls 0.4 |
| Title 1 | 28 / 400, lh 34, ls 0.38 | 28 / 700, lh 34, ls 0.38 |
| Title 2 | 22 / 400, lh 28, ls -0.26 | 22 / 700, lh 28, ls -0.26 |
| Title 3 | 20 / 400, lh 25, ls -0.45 | 20 / 590, lh 25, ls -0.45 |
| Headline | 17 / 590, lh 22, ls -0.43 | - |
| Body | 17 / 400, lh 22, ls -0.43 | 17 / 590, lh 22, ls -0.43 |
| Callout | 16 / 400, lh 21, ls -0.31 | 16 / 590, lh 21, ls -0.31 |
| Subheadline | 15 / 400, lh 20, ls -0.23 | 15 / 590, lh 20, ls -0.23 |
| Footnote | 13 / 400, lh 18, ls -0.08 | 13 / 590, lh 18, ls -0.08 |
| Caption 1 | 12 / 400, lh 16, ls 0 | 12 / 590, lh 16, ls 0 |
| Caption 2 | 11 / 400, lh 13, ls 0.06 | 11 / 590, lh 13, ls 0.06 |

Italic variants exist with the same metrics. Style ids: Large Title/Regular {6:55724}, Body/Regular {1:54200}, Headline {6:55732}, Footnote/Regular {6:55742}. Larger Dynamic Type sizes are present on the page "Text Styles and Dynamic Type" {0:2194} (for example Body 21/26 and 23/29, Large Title 38/46 and 40/48, Title 1 32/39 and 34/41); they were listed by style name but the Dynamic Type category per row was not extracted.

### 5.2 macOS (Text Styles page {0:962})

| Style | Regular | Emphasized |
|---|---|---|
| Large Title | 26 / 400, lh 32 | 26 / 700, lh 32 |
| Title 1 | 22 / 400, lh 26 | 22 / 700, lh 26 |
| Title 2 | 17 / 400, lh 22 | 17 / 700, lh 22 (family "Inter" in the file: unreliable row, see above) |
| Title 3 | 15 / 400, lh 20 | 15 / 590, lh 20 |
| Headline | 13 / 700, lh 16 | 13 / 860, lh 16 |
| Body | 13 / 400, lh 16 | 13 / 590, lh 16 |
| Callout | 12 / 400, lh 15 | 12 / 590, lh 15 |
| Subheadline | 11 / 400, lh 14 | 11 / 590, lh 14 |
| Footnote | 10 / 400, lh 13 | 10 / 590, lh 13 |
| Caption 1 | 10 / 400, lh 13 | 10 / 510, lh 13 |
| Caption 2 | 10 / 510, lh 13 | 10 / 590, lh 13 |

Letter spacing is 0 on every macOS style. Controls use 13 / 510 (lh 16) in practice (buttons, fields, menu items, sidebar rows) rather than Body 13 / 400.

### 5.3 Type used inside controls (read from nodes)

| Control | Text | Provenance |
|---|---|---|
| iOS tab label / icon | 10 / 590 lh 12; 18 / 590 lh 28 | {10464:35322} {10464:35321} |
| iOS large nav title | 34 / 700 lh 41 ls 0.4 | {5827:57542} |
| iOS Liquid Glass button label | 17 / 510 lh 18 | {5473:26005} |
| iOS segmented label | 13.333 / 590 selected, 510 not, lh 18, ls -0.08 | {10456:16908} |
| iOS menu item | symbols 17 / 400, section title 13 / 510, tiles 12 / 510 (shortcut glyph 15 / 510 is in a hidden layer) | see 1.12 |
| macOS tooltip | 11 / 510 lh 13 | {4331:12217} |
| macOS menu item | 13 / 510 lh 15.514 | {4354:3097} |
| macOS alert | title 13 / 700 lh 16, description 11 / 400 lh 14 | {152:9962} {152:9963} |

---

## 6. Resolved to-measure items

References: `05` = 05-components-controls.md section 10 (items 1 to 10), `06` = 06-components-navigation-patterns.md section 7 and "Still to measure" (line 518), `01` = 01-foundations.md.

| Item | Source | Answer from the kits |
|---|---|---|
| iOS button heights (small, regular, large) | 05 #1 | 28 / 34 / 50 (Small / Medium / Large). "About 50 pt large button" confirmed: 50. Radius capsule (1000). |
| macOS button height | 05 #1 | 24 (single size, r 6). Mini/small/large/extra large push buttons are not in the kit. |
| macOS switch regular and mini | 05 #2 | Medium 54x24, Mini 36x16 (also Small 44x20, Large 64x28, XL 80x36). |
| macOS checkbox box, radio | 05 #2 | 16x16; checkbox r 5.5; radio dot 4.8. |
| macOS NSStepper | 05 #2 | 20x24 (r 6). |
| macOS segmented control, text field, search field, pop-up button heights | 05 #2 | all 24; text field r 6, search field and segmented track r 100 / 6. |
| macOS slider thumb / track | 05 #2 | track 6 high; ticked knob 1x20, clicked knob 25x20; dial 24x24. |
| iOS stepper | 05 #3 | 92x32 (halves 46x32). |
| iOS segmented control height | 05 #3 | Small 32 (confirmed), Large 50. |
| iOS text field / search | 05 #3 | list text field row 52; search capsule 44 (or 48 in "48pt" variant), r 296 capsule. |
| iOS menu radius, row height, width | 05 #3 | radius 34; item 40 (single) / 60 (two-line); width 238 (menu) / 250 (context menu). |
| iOS context menu preview radius | 05 #3 | 30 (sm 0.6). |
| Picker: compact date button | 05 #4 | 204x34, r 6. |
| Progress bar and spinner sizes | 05 #5 | iOS bar 4 (r 100); spinner 14 / 20 / 35; macOS bar 6 (Small) / 10 (Medium); macOS spinner 16 / 32. |
| Disclosure glyph | 05 #6 | macOS disclosure button 24x24 r 6; sidebar chevron SF Pro 11 / 700. Animation duration not in the kit. |
| Control-internal font sizes | 05 #7 | see 5.3 (iOS 17/15/13, macOS 13/510 and 11/510). |
| macOS focus ring | 05 #9 | outer spread 3.5 plus inner spread 1, #0088FF, node opacity 0.5 (so 50 percent). |
| iOS tab bar height / inset / corner / label | 06 s7, line 518 | frame 402x95 (88 minimized), pad 16/25/25/25; capsule 62 high, tab buttons 54 high; r 1000; label 10 / 590; icon 18 / 590. iPad tab bar 44 high. |
| iOS nav bar inline and large title heights | 06 s7 | compact 54, large title 125 (iPhone); iPad compact 54, large 131. |
| iOS bar item capsule size and gap | 06 s7 | 44x44 or 48x48 capsule (inner 36x36), r 296; group gap 20 (symbol group), text pad 8. |
| iOS search tab button | 06 s7 | 54x54 (glass 62x62), minimized 40x40 (glass 48x48). |
| iOS sheet radius, medium ratio, grabber | 06 s7 | iPhone 38 (top corners), iPad 32; Medium detent 459 of 874 = 0.525; Large detent 62 below top; grabber 60x4, 6 from top. |
| iOS alert width, radius, button height | 06 s7 | 300 wide, r 34, buttons 48 high capsule. |
| iOS action sheet radius / gaps | 06 s7 | 300 wide, r 34, pad 14, actions 48 high, gap 8. |
| iPad popover radius, arrow | 06 line 518 | r 38, arrow 56x13. |
| iOS list row height, header/footer | 06 s7 | 52 (Regular) / 68 (Tall); header 42/45/48; footer 32; swipe action 44 high. |
| iPadOS sidebar width / rows | 06 s7 | 320; row 44 (r 100); indent step 20. |
| macOS toolbar height | 06 s7 | 44 (toolbar row, XL items 36); title bar row 31. |
| macOS traffic lights | 06 s7 and line 276 | 14x14 circles, gap 9; in the sidebar window 19 (Default) or 12 (Compact) from the left and 52-high header row. |
| macOS sidebar width, rows S/M/L, radius | 06 s7 | 240; rows 24 / 32 / 36; radius 5 / 5 / 8. |
| macOS window radius | 06 s7 | 16 (utility panel 15). |
| macOS sheet / dialog | 06 s7 | radius 16; dialogs 390x318 and 1000x448 in the kit. |
| macOS table row / header | 06 s7 | row 20, header 28, outline indent 15. |
| Scroll bar width | 06 s7 | 12 (thumb 6). |
| Glass blur/tint per surface | 06 s7 | See section 4 (no `GLASS` parameters exposed; recipe is the layer stack). |
| Semantic colours | 01 | Section 3. |

---

## 7. Still missing

Asked for, but not (or not fully) found in the two kits:

- **Glass parameters** (refraction, depth, dispersion, frost, light angle/intensity): the API's `GLASS` effect carries no parameters (section 4.1). Only the surrounding fills, blend modes, inner shadows and drop shadows are available.
- **Increased-contrast and Reduce-Transparency colour values**: no separate semantic values; only mode names "IC - Light/Dark" on iOS Materials, with the same numbers as the normal modes.
- **Figma variables** (names, modes): `GET /variables/local` returned 403 (token lacks scope `file_variables:read`, error says this endpoint requires that scope; Enterprise as well in general). The semantic colour names above come from swatch labels.
- **iOS picker wheel** (UIPickerView row height, visible height, selection bar radius): no wheel component in "Date and Time Pickers".
- **Colour wells**: iOS "Color Pickers" (507:26010) and macOS "Color Wells" (207:14472) pages were not fetched/analysed. Image wells, Face ID, notifications, widgets, activity views, empty states, app icons, Product Bezels, Layout Guides, "System" and iOS "Keyboards" (fetched, not analysed) were also not analysed.
- **iOS inset grouped list**: no grouped list container with section radius in the kit (only row, header, footer, separator, section title). Row separator inset is not given as a number (the separator frame sits inside the Contents column after the 60-wide image block).
- **Medium/large detent values for iPad sheets, form sheet and page sheet sizes**: only the 936x852 iPad sheet.
- **macOS control size sets** mini / small / regular / large / extra large for buttons, text fields, segmented control, popup, search: not in the kit; only the switch knob, progress, toolbar (Medium/XL) and sidebar (S/M/L) have size variants.
- **macOS NSSwitch off-track colour, disabled states, hover state fills**: not extracted.
- **iOS dark values for fills** (Primary/Secondary/Quaternary fill swatches): placeholders only; see 3.3.
- **Motion** values (not in Figma by design).
- **Dynamic Type size tables** per category: the sizes exist on the page but were not mapped to categories.
- **iOS 27 vs 26**: both kits are 27 (see "How this was extracted").

## 8. Differences from earlier research

(Old docs were not edited. Both values given.)

| Item | Old value (file:line) | Kit value |
|---|---|---|
| iOS switch size | track 63x28, thumb 37x24, lens about 58x37.5 (05-components-controls.md:154, S4) | track 64x28, knob 38x24, pressed knob 58x38 (glass layer 60x40). Framework7 64x28 (05:499) matches the kit exactly. |
| Slider thumb | 37x24 (05-components-controls.md:452, 501) | 38x24 |
| Slider track | 6 (S4, 05:501) | 6 (same); iOS progress bar is 4, not 6 |
| iOS stepper | UIStepper 94x32 (05-components-controls.md:174) | 92x32 |
| iOS segmented control | 32 (05-components-controls.md:545 "confirm 32") | 32 confirmed (Small); a Large size of 50 also exists |
| iOS button heights | Framework7 34 / small 28 / large 48 (05-components-controls.md:499) | 34 / 28 / 50 |
| iOS tab bar | "49 + home indicator", floating capsule (01-foundations.md:204); Framework7 toolbar 64 (06-components-navigation-patterns.md:110); forum "62px" with "83px container" (same line) | frame 95 (88 minimized); capsule 62 high, tab buttons 54 high, no 49. The forum value 62 equals the kit capsule height. |
| iOS nav bar | 44 (large title ~96) (01-foundations.md:203) | compact 54 (44 buttons + 10 bottom pad), large title 125 |
| iOS sheet radius | Ionic 10, Framework7 32 (06-components-navigation-patterns.md:191, :354) | iPhone 38; iPad 32 |
| iOS row height | 44 vs 52 (06-components-navigation-patterns.md:354) | 52 and 68 |
| Large title | iOS Body 17 only mentioned (05-components-controls.md:212) | 34 / 700 lh 41 ls 0.4 (new, not a conflict) |
| iOS text field | UITextField 34, capsule 44 to 50 (05-components-controls.md:212); Framework7 searchbar 44 (same) | list text field row 52; search capsule 44 (matches); 48 variant also exists |
| macOS text field | NSTextField regular 22 / "macOS 26 about 28" (05-components-controls.md:212) | 24 |
| macOS NSSwitch | regular about 38x22, mini about 26x15 (05-components-controls.md:154) | Medium 54x24, Mini 36x16 |
| macOS stepper | NSStepper about 13x22 (05-components-controls.md:174) | 20x24 |
| macOS traffic lights | three 12 pt circles, about 8 pt gaps, 7 to 8 pt from left (06-components-navigation-patterns.md:276) | 14x14, gap 9; left inset 19 (Default toolbar) or 12 (Compact) in a 52-high row |
| macOS focus ring | 3 pt at 50 to 60 percent (05-components-controls.md:212) | outer spread 3.5 (plus 1 inner), node opacity 0.5 |
| macOS sidebar rows | "20-28 pt, default about 24" table rows (06-components-navigation-patterns.md:295) | sidebar rows 24 / 32 / 36; table rows 20 |
| Dark label secondary | rgba(235,235,245,.60) (01-foundations.md:85) | #EBEBF5/0.7 |
| Dark label quaternary | rgba(235,235,245,.18) (01-foundations.md:87) | #EBEBF5/0.16 |
| Separator (non-opaque) | rgba(60,60,67,.29) light, rgba(84,84,88,.60) dark (01-foundations.md:89) | #000000/0.12 light, #FFFFFF/0.17 dark |
| System blue | 0,136,255 light, 0,145,255 dark (01-foundations.md:57) | #0088FF / #0091FF, same (no conflict); old link colour #007aff / #0984ff (01-foundations.md:91) is not used by the kit, buttons use #0088FF |
| Fills | secondarySystemFill rgba(120,120,128,.16) (01-foundations.md:99) | #787880/0.16 (same); quaternary old rgba(116,116,128,.08) (01-foundations.md:101) vs #747480/0.08 |

## 10. Verification (2026-12-13)

A second agent re-checked about 330 node ids against the saved JSON (no new API requests). It found 5 mismatches and 4 systematic issues, all fixed above:

Mismatches: (1) alert text-field group cited 5469:8387/8386 with 272x104, those are 160x52, the 272x104 frame is 12616:831; (2) traffic lights 4365:36385 has paddingRight 8 (circles at x 0/23/46), and "240x52" is instance 4358:10146 (4358:9373 and 4358:9902 are 200x52); (3) pressed stepper half base is #747480/0.08, not #767680/0.12; (4) slider track component 5428:5456 is 282 wide, 280 is the instance 10456:2230; (5) menu bar item ids were listed in the wrong order (121:13188 = 47, 13179 = 90, 13170 = 33) and App name has pad-left 11.

Systematic: (6) effect blend modes added (section 4.2b); (7) values read from `visible:false` layers removed or marked "hidden layer" (10456:1242, 10456:1238, 550:50632, 550:50520, 5856:26617, 5533:16234, 495:4743, 4364:26660); (8) node opacity recorded where not 1 (segmented 10460:170/177, disabled slider frame 10456:2227, popover cartouche 4336:13296; others were already listed); (9) macOS toolbar 44 includes 8 bottom padding, page-dot colours come from Mode=Dark nodes (Light identical); (10) "Inter" row marked unreliable, SF Compact usage added.

Re-scan result over all 464 node ids cited in this document (walking ancestors): 8 ids sit in hidden layers, 16 ids carry node opacity other than 1 (10456:1252, 10456:1256, 10456:14397, 10456:1592, 10456:2227 (and children), 10460:170/171/177, 121:11265, 4336:13296, 4349:11607, 4349:11627, 4361:22105, 4361:22106).

## 9. How this was extracted

- Date: 2026-12-13. Figma REST API (`https://api.figma.com/v1`), read-only personal token supplied by the owner (not recorded here).
- Requests (8 in total, all HTTP 200 except one expected 403):
  1. `GET /v1/files/LYHmsYZwrg5SMbo4lJxhA2?depth=2` (iOS, page list)
  2. `GET /v1/files/kgHNclkUvOQRJT7NY9o9Xr?depth=2` (macOS, page list)
  3. `GET /v1/files/LYHmsYZwrg5SMbo4lJxhA2/nodes?ids=` Colors, Materials, Text Styles and Dynamic Type, Layout Guides (2.9 MB)
  4. same endpoint, Buttons, Toggles, Sliders, Steppers, Segmented Controls, Text Fields, Date and Time Pickers, Pop-up Buttons, Contextual Menus, Menus, Progress Indicators, Page Controls (6.1 MB)
  5. same endpoint, Toolbars, Tab Bars, Sidebars, Sheets, Alerts, Action Sheets, Popovers, Lists, Status Bars and Menu Bars, Keyboards, Windows, System, _Kit Helpers (16.8 MB)
  6. `GET /v1/files/kgHNclkUvOQRJT7NY9o9Xr/nodes?ids=` Colors, Materials, Text Styles, Buttons, Toggles, Sliders and Dials, Steppers, Segmented Controls, Text Fields, Search Fields, Progress Indicators (15.9 MB)
  7. same endpoint, Toolbars, Sidebars, Sheets, Alerts, Dialogs, Menus, Popovers, Pop-up and Pull-down Buttons, Windows, Lists and Tables, Disclosure Controls, Forms, Group Boxes, Combo Boxes, Tooltips, Menu Bar and Dock, Scrollbar, _Kit (19.2 MB)
  8. `GET /v1/files/LYHmsYZwrg5SMbo4lJxhA2/variables/local` returned 403 (missing scope `file_variables:read`).
- Rate limits: no 429; no `Retry-After` or `X-Figma-Rate-Limit-*` / `X-Figma-Plan-Tier` header appeared in any response (only `X-Figma-Plan-Tier`, `X-Figma-Rate-Limit-Type`, `Retry-After` listed in the CORS expose header). No retries.
- Files, from the API:

| Kit | name | lastModified | version | components / component sets / styles (file-level counts) |
|---|---|---|---|---|
| iOS | "iOS and iPadOS 27 (Community)" | 2026-12-13T02:13:34Z | 2432273768238483565 | 43 / 107 / 84 (depth-2 file view); nodes responses list 1246 / 175 / 54 for the fetched pages |
| mac | "macOS 27 (Community)" | 2026-12-13T02:13:44Z | 2432249832400759305 | 35 / 47 / 32 (depth-2); nodes responses list 1657 / 126 / 32 |

- Fetched pages: all component pages of both kits except iOS Color Pickers, Empty States, Face ID, Notifications, App Icons, Widgets, Activity Views, Product Bezels, Cover, Getting Started, License, Change log; macOS Color Wells, Image Wells, Notifications, Pointers, Product Bezels, Examples (not fetched).
- Analysis: Python scripts that walk the saved JSON (absoluteBoundingBox, cornerRadius, rectangleCornerRadii, cornerSmoothing, layoutMode, padding*, itemSpacing, fills, strokes, effects, text `style`). Raw JSON is kept outside the repo in the session scratchpad; only measurements are written here.
- Not verified: values in this document are the kit's design values at 1x for the fetched variant (default Light or the mode named). Dark-mode and per-state values were read where the kit exposes them as separate variants; where only a single mode is listed, the other mode was not read.
