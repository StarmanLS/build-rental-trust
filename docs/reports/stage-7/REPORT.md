# Stage 7 report: photos of each area

31 December 2026. Branch `stage-7-area-photos`, from `main` at `685d18b`. All people, homes and photos are fictional.

## What works

- **List.** Five questions about the home make a list of places to photograph, with keys, cards and meters. Items can be added or removed.
- **Photograph.** Each place needs a photo and a condition: good, worn or damaged. Only the author sees it until it is sent.
- **Check.** The other person accepts everything, or says "I see it differently" on one item, with a note and photo. The author can correct it and send it again.
- **Lock.** When both accept, the record locks. The app and the database both refuse changes.
- **Move out.** The same list opens with each move-in photo beside the new one. The result shows only what changed first.
- **Cases.** A damage case shows both photos to both people, and to the reviewer if a person decides.
- **Renewal.** The first move-in record follows into the new period.
- **PDF.** Either person can download the record with its photos.

The study of 15 products is in `docs/research/HOME-RECORD-15.md`.

## How it is built

| Part | File |
|---|---|
| Template | `server/home-template.ts` |
| Drafts, photos, sharing | `server/home-record.ts` |
| Answers and lock | `server/handover.ts` |
| PDF | `server/home-record-pdf.ts` |
| Screens | `app/handover-panel.tsx` |
| Database | `db/migrations/015-area-photos.sql` (additive) |

## Checks

| Check | Result |
|---|---|
| Automated tests | 184 of 184 (was 174) |
| Typecheck and build | Passed |
| PostgreSQL 16 on this machine | Passed, including two sends at once, and accepting an old version while a new one is sent |
| Browser journey at 1280px and 390px | Passed |
| Stage 2 to 6 browser journeys, rerun | Passed at both sizes |
| Database made by the previous version | Opened; old records can be read and printed |

Screenshots: `docs/evidence/stage-7/`.

## Found and fixed on the way

The Stage 5 journey failed once. The picture reader had read one zero on a stamp certificate as both an O and a zero, so a correct certificate showed "needs a look". A failing test was written first, then the fix. The Stage 5 journey passes again at both sizes.

The Stage 2, 3, 4 and 6 journeys ran just before that fix and before the PDF layout change. All automated tests, the build and the PostgreSQL check ran after both.

## Limits

- **It cannot stop a dispute.** It leaves little to argue about, but anyone can still go to court.
- The date is when the photo was added to the app. An older photo from the phone's gallery cannot be ruled out.
- The app refuses the exact same file at move-out. It cannot spot a re-saved copy.
- Photos are kept in the database. A real launch needs file storage.
- Not tested on a real phone camera, or on the owner's own `.local` database. Copy that folder before the first run.
