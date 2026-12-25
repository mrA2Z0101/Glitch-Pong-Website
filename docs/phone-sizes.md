# The iPhone app at every screen size

The app plays sideways only, on iPhone only, and its page runs to the very edges of the glass. On a phone with a notch or a Dynamic Island that means three strips of the screen are not the game's to use: one at each side, and the home bar's along the bottom. This page lists the screen sizes the app has to fit, what the game does at each, and the tests that hold it there.

## The sizes

Every screen an iPhone on iOS 16 or later can have, in points, sideways. iOS keeps the same strip clear on both sides, whichever way round the phone is held.

| Screen | Phones | Side strip | Home bar strip |
|---|---|---|---|
| 568 × 320 | SE (2nd and 3rd), 8, with Display Zoom on | 0 | 0 |
| 667 × 375 | SE (2nd and 3rd), 8 | 0 | 0 |
| 693 × 320 | 12 mini to 16e with Display Zoom on | 39 | 17 |
| 736 × 414 | 8 Plus | 0 | 0 |
| 812 × 375 | X, XS, 11 Pro, 12 mini, 13 mini | 50 | 21 |
| 844 × 390 | 12, 13, 14, 12 Pro, 13 Pro, 16e | 47 | 21 |
| 852 × 393 | 14 Pro, 15, 15 Pro, 16 | 59 | 21 |
| 874 × 402 | 16 Pro, 17, 17 Pro | 62 | 20 |
| 896 × 414 | XR, XS Max, 11, 11 Pro Max | 48 | 21 |
| 912 × 420 | Air | 68 | 20 |
| 926 × 428 | 12 Pro Max, 13 Pro Max, 14 Plus | 47 | 21 |
| 932 × 430 | 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus | 59 | 21 |
| 956 × 440 | 16 Pro Max, 17 Pro Max | 62 | 20 |

The two 320-high rows are the tightest: they are what a phone reports when its owner has turned on Display Zoom (Settings, Display & Brightness, Display Zoom, Larger Text).

## What the game does

| Where | Rule |
|---|---|
| Every menu panel (Settings, Store, Stats, Achievements, Daily Glitch, Multiplayer, Custom Match, Arena, Difficulty) | The panel is as wide as the screen less the side strip on each side, and stops above the home bar's strip. Its pinned Back row is solid, so the list behind never shows through |
| Mode screen | The Custom Match button sits above the home bar |
| Custom Match | Every option is a full-size touch target (44 points high) |
| Main menu, 320-high screens | The Daily Glitch chip is smaller and further left, so it keeps off the title |
| During play | The Heat bar, the level bar and the DROWSY warning start in from the side strip and are lifted off the home bar together |
| The Eye, 320-high screens | His name card is his name alone, without the CORE ENTITY line, so the card stops short of his ring of shots |
| Match summary | Its margins are in from the side strip. The MENU and LEVEL DETAILS buttons sit above the home bar. If the XP rows would run into the buttons, the biggest rows stay and the rest share one line (`4 MORE`), so the total still adds up. Three unlocks that will not fit on one line take a line each |
| Coin banner and achievement pop-ups | While a phone's match summary is up they stand in the empty column to its right, one under the other, instead of on top of the result. When the summary goes the coin banner goes with it; a pop-up still showing returns to the top of the screen |
| Perk select | The three cards keep in from the side strip, and a tap is tested against the same card positions that were drawn. On 320-high screens with a home bar the cards are a little shorter so the prompt under them is clear of it |

On a phone with no notch and no home bar every one of these works out to what the game did before, apart from the 44-point Custom Match options and the notices standing beside the summary. A desktop window is not changed at all.

## How it was checked

All 13 sizes were run in a headless browser set to each screen size, with the side and bottom strips set to match, on the app's own bundle (`ios-app/www`). Each run walks every screen: the main menu, all five Settings tabs, every Store tab, Stats, Achievements, Daily Glitch, the mode, multiplayer and Custom Match screens, arena and difficulty, the countdown, play at low and Critical Heat, pause, every phase of the Eye, the match summary in several fillings, level-up, perk select and game over. Lists are scrolled to their ends. On each screen the run looks for controls that are cut off, covered, under the notch or under the home bar, touch targets under 44 points, text that is cut off or overlapping, and notices lying over other text.

That is a browser drawing the page at an iPhone's size. It is not an iPhone. What it cannot show: how the real notch's shape sits against the curve of a panel's corner, and anything iOS draws itself.

## The tests

`tests/phone-sizes.test.mjs` holds the same 13 sizes and checks, at each one, that the perk cards and the summary's margins, buttons, Daily Glitch card and notice column clear the side strip and the home bar; that the fullest summary a match can give fits above the buttons with every point of XP still counted; that the notices move beside the summary and back; that the Eye's card stops short of his shots on a 320-high court; and that with no strips the layout is the one the game always had.
