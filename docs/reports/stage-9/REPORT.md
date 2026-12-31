# Stage 9 report: repairs

31 December 2026. Branch `stage-9-repairs`, from `main` at `5fe29fc`. All people, homes and money are fictional.

## How it works

1. The tenant chooses the kind of problem, sees safe checks to try, then sends a description, urgency and photo.
2. The landlord suggests a visit, a price and who pays, or declines with a reason.
3. The tenant agrees or asks for another plan. Nothing is agreed by silence.
4. The landlord says it is finished, with a photo if they have one.
5. The tenant confirms it works, or sends it back.

The Overview shows open repairs and tells each person when it is their turn. "Open repairs" replaces the empty maintenance cards.

## Rules the server keeps

- Only the two people in the tenancy can see a repair or its photos.
- Each step belongs to one side and works only from the right state.
- The database refuses to change or remove a saved step or photo.
- Asking the tenant to pay needs a reason, and the tenant must agree.
- IC numbers and threats are sent back.

The suggested answer times are 1, 3 or 7 days. They are our guide, not a legal limit.

## Also changed

The fair decision step looked only at chat to see whether the landlord was told about a repair. It now also reads repair reports. This had a failing test first.

## Checks

All run on our own machine, not on GitHub, at the owner’s request on 31 December 2026.

| Check | Result |
|---|---|
| Automated tests | 190 of 190 |
| Typecheck and build | Passed |
| PostgreSQL check, including two people acting at once | Passed |
| Older database upgraded with its records kept | Passed |
| Stage 2 to 7 and stage 9 browser journeys at 1280px and 390px | Passed |

Study: `docs/research/REPAIRS-15.md`. Screenshots: `docs/evidence/stage-9/`.

## Not included

Contractors, video, and a claim for repair costs from inside the repair. The tenant can open a fair decision case for that in Chat.
