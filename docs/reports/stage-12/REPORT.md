# Stage 12 report: ideas from other products

31 December 2026. Branch `stage-12-comparisons`, from `main` at `36e4669`. No migration. All people, homes and money are fictional.

The study is in `docs/research/PAYMENTS-DEPOSITS-CHAT-AGREEMENTS.md`. Four ideas were added:

| Added | Where | What it does |
|---|---|---|
| Rent record | Payments | A PDF with each month and slip. Money the landlord confirmed is kept apart from slips that only match |
| Calendar file | Payments | Unpaid rent days, the stamping deadline and the last day, with a reminder two days before |
| Copy of messages | Chat | A page with every message, name and time, in any language |
| Renewal reminder | Overview | Shown to both people from 90 days before the end, until someone makes an offer |

Only the two people of the tenancy can download these.

## Checks

All run on our own machine: 206 of 206 tests, typecheck, build, the PostgreSQL check, and the full run at 1280px and 390px. So were the stage 2 to 7, 9 and 10 journeys at both sizes. The rent record and message copy were also looked at by eye.

## Found and fixed

The last full run failed. Changing tabs twice within half a second skipped the second reload, so a new tenancy stayed hidden until the next tab change. The page now reloads as soon as the half second is over. The full run has a check that failed on the old code at both sizes and passes now.

## Limits

- A calendar file does not update itself. Download it again after a change.
- The copy of messages is a normal file and could be edited later. It says so.
- The rent record cannot show payments that were never recorded here.
