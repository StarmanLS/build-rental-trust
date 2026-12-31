# Stage 16: visits and a new look

## Visits
- A landlord or agency opens half-hour times. A tenant picks one, or suggests another.
- A person always confirms. The street address and unit show only after that.
- Either side can cancel with a reason. Afterwards each says what happened, and the tenant says if the home matched its listing.
- Limits: 60 days ahead, 40 open times for a home, 5 planned visits for a person.

## New look
- Five sets of flat drawings were replaced by one family of 3D icons (Microsoft Fluent Emoji, MIT licence).
- A rounder typeface, Figtree (Open Font Licence). Icons and typeface are kept in the project.
- Subtitles, repeated banners, extra tiles and most help text were removed. The 25 main pages went from 6,684 words to 3,955, which is 41% fewer.
- Lines that say something is not verified, not real money or not checked by a lawyer were shortened, not removed.
- Tasks waiting for an answer always show. Dates and news sit behind "Show all".

## Checks, all on this machine
- 237 of 237 tests, type check, production build and the PostgreSQL check passed.
- Browser journeys 2, 3, 4, 5, 6, 7, 9, 10, 13, 15 and 16 and the full run passed at 1280 and 390 pixels.
- The private link passed its page and step checks at both sizes, and an older saved copy upgraded.
- The journeys caught one real fault in the new look: with nine tasks, "Read and sign the agreement" was hidden. It is fixed.

## Not done
- No phone reminders for visits, because messages are not connected.
- The look was studied against 8 sources, not 15. See `docs/research/DESIGN.md`.
- Homes still have one outside photo each.
