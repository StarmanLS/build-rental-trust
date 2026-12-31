# Stage 8 report: colour and look

31 December 2026. Branch `stage-8-colour`, from `main` at `1e8cc5f`. All people, homes and money are fictional.

## The rule

The page stays white. Coral means "do this". Colour elsewhere comes from small drawings and four soft tints, so it helps people find their way.

| Colour | Used for |
|---|---|
| Coral | Main buttons, the selected tab, things waiting for you |
| Green | Done, safe, held |
| Yellow | Dates |
| Blue | Documents and photos |

Airbnb, Lemonade, SPEEDHOME and Zillow Rental Manager all use a white page with one strong colour. Airbnb adds coloured, slightly solid icons, which is where the idea for the tabs came from. All drawings here are our own.

## What changed

- Each tab, page title, summary card and notice has its own coloured drawing.
- Overview opens with a warm welcome panel.
- Each property card shows a drawn home that fits its type.
- Small grey text and the coral buttons are darker, so they are easier to read.

## Found and fixed on the way

- A new photo record gave two notices for the same thing. Now there is one.
- Overview showed the photo record as "Done" before the other person had checked it. Now it says who it is waiting for.

Both had a failing test first.

## Checks

| Check | Result |
|---|---|
| Automated tests | 184 of 184 |
| Typecheck, build and PostgreSQL check | Passed |
| Stage 2 to 7 browser journeys at 1280px and 390px | Passed |
| Text contrast on 11 desktop screens | Nothing below 4.5 to 1, where text sits on a plain colour |

Screenshots: `docs/evidence/stage-8/`. Text on gradients and pictures was checked by eye only.
