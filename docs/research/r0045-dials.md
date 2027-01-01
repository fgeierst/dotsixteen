# r0045 feat(knob): what the dials do for hand and eye, and four kinds compared

- **Status:** Done: built without the ring and its symbols, see [d0055](../decisions/d0055-dials.md). A test on a real phone is open
- **Date:** 2027-01-01
- **Decisions:** [d0055](../decisions/d0055-dials.md), and before it [d0021](../decisions/d0021-line.md), [d0024](../decisions/d0024-values.md), [d0044](../decisions/d0044-value-keys.md), [d0049](../decisions/d0049-knob-edge.md)

## Question

The dials were built for a drag with the mouse, and [r0036](r0036-value-keys.md) looked at their keys. How do they do by hand, with mouse and thumb, and what would be better?

## Answer

Keep the dial, but let it do what it looks like: turn when one circles around it, stop at the ends of a value, go one step at a tap, and show where the value began.

Nothing we read says that a dial is the fastest way to set a number. Where that was measured, typing was, unless the change was small. Here typing is always at hand, as the value is in the code. The dial is for what typing is bad at: trying values while looking at the result.

## How

1. **The dials as they were.** A script turned those of 0.47.0 (`245de64`), as built, in Chromium: in a window of 1280×800, and as an iPhone 15. It read the code after each move.
2. **Four kinds in a model,** a small copy of the editor outside of the app, where one can turn five values and race the kinds against each other.
3. **Reading:** studies of knobs and sliders, and what other tools do.
4. **The new dials,** as built, again by script, with mouse and with simulated touch.

Not used: people, a real phone, Safari, Firefox. So nothing here says how fast or how pleasant a kind is for someone, only what it does.

## The dials as they were

| What was done | What came of it |
|:--|:--|
| A full clockwise circle around the dial, radius 18 px, from 240px | 240px, and never more than 241px on the way |
| Half a circle | 233px: less, though it was turned to the right |
| A quarter | 240px |
| `opacity: 0.9`, 50 px to the right, or down | 1.9, or -0.1. The steps are 0.1, so 0.35 cannot be reached |
| On a wide window, to its right edge, from 240px | 444px |
| On the phone, to its right edge, from 240px | 263px. 200 px up from there: 303px |
| Escape while the dial is held | Nothing. Undo goes back in one step, but the dial goes too |
| A click on the value dial, or the wheel over it | Nothing. On the time dial, a click undoes |
| A tap on a number, and a second one | No keyboard. To type, one has to tap beside it |

**Why a circle does nothing:** the dial adds up right and up, at 5 px a step. At the angle *a*, a circle of radius *r* has gone `r · (sin a + cos a − 1)` in that direction. That is 0 after a quarter and after a whole turn, and below 0 in between: 8 steps back at the worst for 18 px.

## What studies say

- **Knobs on a touch table** ([Voelker et al., 2015](https://hci.rwth-aachen.de/publications/voelker2015c.pdf)): 20 people turned knobs 7 cm wide. With one finger on glass it took 1.47 s with 1.06 overshoots, with two fingers 1.83 s and 0.58, with a real knob 1.21 s and 0.60. One finger on glass also suffered most when people did not look. So on a screen, people overshoot, and single steps and visible ends should help. Our dials are 0.8 cm or so, and were not tested there.
- **Entering numbers in a cockpit** ([Lanoix, 2023](https://publications.polymtl.ca/56777/1/2023_Lanoix_Mechanical_Device_Touchscreen_Widget_Effects.pdf)): 20 people, seven devices, on a shaking seat. Keypads were fastest for medium and large changes, and liked best. For small ones a real rotary was faster than anything on the touch screen. Dragging the value itself was the slowest, overshot more than the rotaries, and was liked least.
- **Mixing board or mouse** ([arXiv 1110.2520](https://arxiv.org/abs/1110.2520)): 12 people set sliders. The board was 24% faster in all, but not while moving a slider: it won on the way between them. So a second look at how one gets to a dial may be worth more than one at how it turns.

## What others do

| Who | How it works | For us |
|:--|:--|:--|
| [Cubase](https://steinberg.help/cubase_pro_artist/v9/en/cubase_nuendo/topics/preferences/preferences_editing_controls_r.html) | A setting: circular, relative circular (does not jump to the click), or linear | Both gestures have their people. We tell them apart by the path, without a setting, and never jump |
| [JUCE](https://forum.juce.com/t/rotary-knob-movement-sensitivity/48280), for audio plugins | The same modes. Its steps by speed do not work in the circular one. In a circle, more distance from the middle is finer | Speed for slides only, as well |
| [Chrome DevTools](https://developer.chrome.com/blog/quickly-change-css-values) | Arrow keys and the wheel change a number. Shift is 10, Alt is 0.1 | Alt as a tenth. Not the wheel: it would fight with scrolling the code |
| [Blender](https://docs.blender.org/manual/en/5.2/interface/controls/buttons/fields.html) | Drag a field sideways. Ctrl snaps, Shift is finer, Escape cancels | Escape. Shift already means ten here |
| [OBSlider](https://github.com/ole/OBSlider), for iOS | Finer with more distance from the slider: half from 50 points, a quarter from 100, a tenth from 150 | Hidden, and the dial needs up and down for itself |
| [Scrubbable CodeMirror](https://www.redblobgames.com/x/2550-scrubbable-codemirror/) | Alt and a drag on a number in the code | On touch there is no Alt |
| [ios-haptics](https://unpkg.com/ios-haptics@3.1.1/README.md) | A hidden switch made Safari tick from iOS 17.4 on | By its own account Apple closed that in iOS 26.5. No ticks to feel on an iPhone |

[WCAG 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements) asks for a way without dragging, with a single pointer. Keys alone do not count, a text field does. Typing the value in the code is such a way. A tap on the dial is a more direct one.

## Four kinds compared

| Kind | For | Against |
|:--|:--|:--|
| **As it was:** slides only | Fine with a mouse, and one gesture is easy to build | Looks like something else. No ends, and little room on a phone |
| **Turns only** | Does what it looks like. Further out is finer | 30 steps a turn, so 80 steps take almost three rounds |
| **The number itself,** without a dial | Nothing extra to see, and known from design tools | In an editor, a drag over a number selects text. A finger covers the number |
| **Both, with ends** (built) | Takes whatever gesture one tries | A slide could be taken for a turn, see below |

Ideas that were left out:

- **A ring for the range or the way from the first value, and one around the time dial.** Shown in the model, turned down by the user for a single stroke at the first value.
- **Plus and minus on the two halves.** Shown, turned down as well. The halves still work.
- **Soft clicks as sound,** in place of haptics. Could be switched on in the model. Not built, nobody asked for it.

## The new dials

**How a turn is told from a slide.** Each drag begins as a slide. Every 5 px the direction of the path is compared with the one before. If it has bent by more than 50° in all, the same way as it goes around the middle, and has gone around by more than 40°, it is a turn, and is counted as if it had been one from the start. A sharp corner (80° or more) starts that count again, and so does a path more than 90 px away from the middle.

By simulated touch, as an iPhone 15, on a width. At 30 steps a turn, 360° should be 30:

| Gesture | Steps |
|:--|--:|
| Circle of 360°, radius 20 px, wobbling by 2 px | +29 |
| The same back, starting at the right | -29 |
| A quarter | +7 |
| 80 px to the right, sagging by 6 px | +19 |
| 120 px up, along the arc of a thumb | +35 |
| 60 px to the right and back again | -1 |
| A sweep of 80 px to the right and 60 px up | +34 |

All four slides stayed slides: at 4 px a step, they come out as their length says.

**Speed.** Up to 0.4 px per ms, 4 px are a step. Beyond that it grows, to eight times as much. The numbers were chosen by hand in the model, and not tuned with people.

**Cost:** the file that holds the dials grows by 1.3 kB, to 35,998 bytes. It loads a second after the start. Nothing else went over its budget.

## Open

- How all of this feels on a real phone, and in Safari and Firefox.
- Whether anyone finds out that the halves of the dial can be tapped. Only its tooltip says so, and a phone has none.
- Whether quick moves are too quick, or 4 px too short for a thumb.
- On touch, tapping a number still gives no way to type it.

## Sources

They are linked above. The one on the mixing board was opened as the paper itself. All others were read through summaries, so their numbers should be checked before they are quoted elsewhere.
