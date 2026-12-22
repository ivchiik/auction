# Visual implementation handoff

## Characters

Keep the same four casts in the same order when switching between All, Heroes and Villains. Show the number of eligible cards and the supported table size before setup. Use the existing selection treatment, retain accessible selected states and let long titles wrap on small phones. Keep the original rating method visible and the score hidden until the verdict.

## Actors and Animals

The [paired lineup boards](exports/actors-animals.png) share the editable `canvas/Card library.bl` file with Food. Lead with the five-pick lineup on a forest surface. Put price, roles and a clear action together. Below it, give each specialty a separate row and info target. The 393-point boards show the hierarchy. Let longer titles wrap and allow the list to scroll on smaller phones.

## Food and UFC

The [Food reference](exports/food.png) is editable in `canvas/Card library.bl`. Food sits beside Sports. Open Sports to find UFC. Lead with the constrained lineup and its five required picks, then show the single pools. Food uses a fork and knife and UFC uses a fist. The cards use initials and short descriptions so they work offline. Keep numerical scores and grade breakdowns behind the verdict. Studio shows the rating and its basis in the editor.

## Core game

Five reviewed core screens are saved in `canvas/Auction.bl`; two new sport/mode screens are in `canvas/Sports.bl`. PNG references are in `exports/`. Codex created these through Brilliant's local MCP. The Auction rename and result averages are reflected in the core screens. The last edits returned ready with no composition overflow warnings; exported screens were visually inspected.

Match the warm editorial direction, Fraunces headings, forest/ivory contrast, topic pastel surfaces, modest 12–20pt corner radii and generous whitespace. The designs use Inter for body; DM Sans is an acceptable consistent native substitute if already installed. Theme palette is in BRIEF.md.

Baseline is 393×852, but implement responsive screens, not fixed coordinates. Use safe areas from the actual OS; never draw fake status bars/home indicators. Use native input, keyboard-aware scrolling and bottom pinned controls with enough space on a short screen. Minimum 48pt tap target. Dynamic content must wrap or truncate intentionally.

The visual examples use NBA/Jordan as composition placeholders. The actual curated sports pack may be NFL quarterbacks; preserve its real name, note, image and rating basis. Do not invent NBA pack support to match an image. Use the actual data selected by phase 1, and show decorative topic art or safe initials when a remote image is absent.

Auction mock represents a mid-draft state: $4 current bid, $16 budget, three empty slots -> maximum legal bid $14. Buttons raise by $1/$2/$3 and show their resulting amount as hint/accessibility label. Display explicit budget reserve explanations when disabled. Hide ratings and bases that expose scores before the verdict. Respect forced bidding.

Missing from static screens but required in app: topic pack chooser, pre-verdict hidden-roster state, roster drawer, quit/resume flows, rules, local settings, history details, disabled/empty/loading/corrupt-save states. Apply the same system to these.

The giant winner score is a compositional example, not a seeded test expectation. All stats, grades, winner/tie and best-buy/overpay must come from real completed engine state. The Daily screen has five topics and honest on-device progress; it is not synchronized with website history.

The final user-approved app name is Auction. `exports/app-icon.png` is the reviewed original 1024px icon, editable in `canvas/Brand.bl`; its monogram is now “a.”. The updated exports have already been copied to `assets/icon.png` and `assets/adaptive-foreground.png`. Preserve the existing native identifiers for installed-save continuity.

Phase 3 sports direction: sport choice first, then modes, with current/all-time selection where supported. Prioritize the Starting XI mode and show its exact budget and formation. The new soccer reference is a scrolling page; do not squeeze it into a fixed phone height. Native implementation should use its existing shared components and accessible controls. Fraunces needs sufficient natural line height for descenders, including bold display headings.

Android foreground and splash artwork is now provided as `exports/adaptive-foreground.png`, a transparent 1024px Brilliant export with the mark comfortably inside the safe area. Use it over the forest `#193D31` adaptive background. Copy the supplied assets; no raster redraw is necessary.

## Soccer player pools

The editable Brilliant file `canvas/Soccer pools.bl` contains two boards. The [selected rivalry](exports/soccer-clasico.png) keeps the era switch and Starting XI card in place. The [player pool sheet](exports/soccer-pools.png) shows its full scrollable content. Fit the sheet to the safe area and let its content scroll on short phones.

Keep the selected pool when switching eras. The paired shirt colours identify rivalries, and each pairing also spells out the clubs. The league rows include country names. German internationals have their own section because the players can play abroad. Give the selected option a checkmark and an accessible selected state. All players restores the original modes.

## Catalog Studio

The editable Brilliant board in `canvas/Catalog studio.bl` shows the [local football editor](exports/catalog-studio.png) at 1360 × 920. Use Fraunces for the wordmark, heading, selected name and rating. Set filters, data rows and edit controls in DM Sans. A forest marker identifies the selected row, and the panel repeats the name and era above the score. Initials keep the list useful offline. The API link opens the current search as JSON.

On narrow screens, keep the rating and position visible. Open the editor in a separate view with a return control so the fields have room. Keep the original score, basis and change history distinct from the editable score. This is a separate local tool for managing data. The mobile game's rating reveal rules stay intact.

The same canvas contains [a beginner's guide to saving a score](exports/backend-lesson.png). It follows a hypothetical edit to Haaland's current card and shows why his all-time card stays unchanged.

The [12-player rating review](exports/rating-review.png) is a separate board in the same Brilliant file. Keep the original and proposed scores together. The list shows each player's primary position. Only the detail view changes when a reader tries another position. Make the percentages readable without the bars, let readers expand a skill group, and place the evidence beside the estimate. Keep saving and history in the editor.

The board shows Shooting expanded. Align each skill's percentage under Weight and its two grades under their periods. The 30% beside Shooting refers to the whole striker score. The five indented percentages divide that 30%. Keep the explanation beside those rows on smaller screens.

The [specialist board](exports/rating-specialist.png) shows Kane in the same review. For specialist roles, place the two score inputs and the combined value below the score card. Display the three figures to three decimal places and keep percentages next to each role. On small screens, stack labels and values in three rows. The attribute table shows the combined contribution of each group. Omit the comparison when the selected role is a standard position.

The [Game reading board](exports/rating-game-reading.png) shows Busquets with the new group open. Put it first on outfield cards. Each of the three rows pairs a definition with a share of the group and two grades. Keep the definitions visible on narrow screens. A 0% group still has grades and a short explanation of when they count. Show only the six goalkeeper skills for Neuer. A preview changes only the detail area and never grants a position to a card.

## Explaining a score

The [editable Score guide](canvas/Score%20guide.bl) and [export](exports/score-guide.png) use Merab Dvalishvili's bundled UFC card. Show the grade, share and points together, with the original rating nearby. The six contributions total 89.70. Round only the total to display 90. Players can open this explanation from a revealed roster or a saved result. The original rating of 89 remains part of the record.
