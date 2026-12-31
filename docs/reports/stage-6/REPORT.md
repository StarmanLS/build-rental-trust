# Stage 6 report: renewals and agreed changes

31 December 2026. Branch `stage-6-renewals`, from `main` at `8c2c002`. All people, homes and money are fictional.

## What works

- **Renew.** Either person offers a new end date and rent. The other accepts or declines. Accepting sets up the next period, from the day after the last day.
- **New period, own papers.** It has its own agreement and stamping. The agreement choices are filled in from the last period.
- **Deposit moves across.** Nothing new is paid in. It moves when both confirm that the old period is complete and any claim is settled.
- **Change.** Either person offers a change to pets, smoking, small repairs, bills, notice or occupants. It counts only when both have signed. Rent and dates change through a renewal.
- **Reminders** go to the person who must answer. The rent account and WhatsApp link follow the new period.

## How it is built

| Part | File |
|---|---|
| Renewals | `server/renewals.ts` |
| Signed changes | `server/agreement-changes.ts` |
| Deposit move | `server/deposits.ts` |
| Screens | `app/agreement-panel.tsx` |
| Database | `db/migrations/014-renewals-changes.sql` (additive) |

## Checks

| Check | Result |
|---|---|
| Automated tests | 174 of 174 (was 167) |
| Typecheck and build | Passed |
| PostgreSQL 16 on this machine | Passed, including two answers to one renewal and two deposit moves at the same moment |
| Browser journey at 1280px and 390px | Passed |
| Stage 2 to 5 browser journeys, rerun | Passed at both sizes |
| Database made by the previous version | Opened with its records unchanged |

Screenshots: `docs/evidence/stage-6/`.

## Limits

- A signed change may need its own stamp. The app says so but does not stamp it.
- The deposit is not topped up when the rent rises.
- The wording has not been checked by a Malaysian lawyer.
- The owner's own `.local` database was not tested. Copy that folder before the first run.
