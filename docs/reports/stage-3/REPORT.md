# Stage 3 report: fair two-way reviews

31 December 2026. Branch `stage-3-two-way-reviews`, from `main` at `3064911`.

## What works

- **Who.** Only the two people of a completed tenancy, once each. The tenant writes about the landlord side and the property, kept separately. The landlord side writes about the tenant. Cancelled tenancies cannot be reviewed.
- **When.** 14 days from completion, to the end of the last day in Malaysia. Both reviews appear together, or one alone after the window closes. A review being checked makes the other wait. Nobody is told that the other person has written.
- **Wording checks.** IC numbers, phone numbers, emails, addresses, links and clear threats are sent back to the author. Protected matters, crime accusations and unclear cases go to a moderator. These are fixed word lists in English and Malay, not AI.
- **Moderation.** Allow, remove exact words visibly, or refuse, always with a reason. Moderators never see or decide cases from their own tenancies. Each decision can be appealed once, to a different moderator.
- **After publication.** One reply each, checked the same way. Reported reviews stay up as "Being checked", except for private information or a threat, which hides them at once.
- **Who can read.** Tenant reviews: the tenant, the writer and moderators only. Landlord and property reviews: an invited tenant, and signed-in viewers of that published listing. Landlords are told this beside the listing form and on the Reviews tab.
- **Numbers.** Topics are shown separately, with counts. No averages below three reviews. No overall score, ranking or badge.

## How it is built

| Part | File |
|---|---|
| Review rules and visibility | `server/reviews.ts` |
| Window length, questions, report rules | `server/review-questions.ts` |
| Wording checks | `server/review-text.ts` |
| Screens and moderation queue | `app/reviews-panel.tsx` |
| Database | `db/migrations/011-two-way-reviews.sql` (additive) |

The existing reviewer tab is now called "Reviewer", because "Reviews" is a tab for everyone.

There is no background timer. A review that is due is published the moment someone opens a page that could show it.

## Checks

| Check | Result |
|---|---|
| Automated tests | 137 of 137 (was 120) |
| Typecheck and build | Passed |
| PostgreSQL 16 on this machine | Passed: 15 rounds of both people saving at the same moment, and two replies racing |
| Early leaks | Raw server answers compared before and after a submission, for the other party, a moderator and an outsider |
| Browser journey at 1280px and 390px | Passed: write, publish, reply, report, moderate, appeal, invited tenant |
| Stage 2 browser journeys, rerun | Passed at both sizes |
| Database made by the previous version | Opened with its completed tenancy and history intact, ready to review |

One gap was found while rereading the code and closed with a failing test first: with a report and an appeal open together, the second decision could bring back words the first had removed.

Screenshots: `docs/evidence/stage-3/`. One older test counts eleven migrations instead of ten.

## Fictional reviews

Stop the preview, then run `npm run sample:reviews`. It adds five completed tenancies between Aina and Daniel, and a second moderator for appeals. It never runs by itself, never changes existing records, and does nothing if run again.

## Not tested

- The owner's own `.local` database. Copy that folder before the first run.
- Screen readers, and browsers other than Chromium.

## Limits

- Word lists miss things and sometimes stop harmless words. Reports and moderators cover the rest. Languages other than English and Malay are not checked.
- There is no screen for browsing published listings yet. The server enforces who may read those reviews, but today only an invited tenant sees them on screen.
- Appeals need at least two moderators.
- The wording and the rules on protected matters have not had a Malaysian legal review.
