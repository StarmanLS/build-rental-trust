# Stage 2 report: trust gates and tenancy lifecycle

31 December 2026. Branch `stage-2-trust-gates-lifecycle`, from `main` at `bf030b9`.

## What works

**Trust gates.** All four defects were first reproduced by a failing test.

- Changing an address, unit or building now warns in plain words, resets the review and map pin, and pauses a published listing. Letter case and spacing do not count as a change. Past decisions stay, each with the address it applied to.
- A registered agent needs a registration and an owner authorization letter, both to submit and to be approved. A checklist shows what is missing.
- Flagged locations reach the reviewer with the reasons, entered address, selected place and previous pin. The reviewer confirms, rejects or asks for a correction, in writing, and never on their own property.
- Published listings carry their photos, cover first. Photos on private, paused or outdated listings stay private.

**Tenancies.** A tenancy can be edited as a draft, cancelled, ended early and completed. Once confirmed, every change needs both people. No answer shows as "Awaiting response", never as agreement. A disagreement is a separate record and changes nobody's access. A property cannot be confirmed twice for the same days.

**What needs you.** Each person's Overview lists requests waiting for them.

## One addition to the prompt

The same list also shows key dates: a tenancy starting within 14 days or ending within 60, a missing move-in record, and a term that has ended. Fixed rules on saved dates, no AI, nothing sent.

## How it is built

| Part | File |
|---|---|
| Lifecycle rules and overlap check | `server/lifecycle.ts` |
| "What needs you" list | `server/next-steps.ts` |
| Address comparison, Malaysia dates | `server/address.ts`, `server/dates.ts` |
| Location decisions, agent documents | `server/property-verification.ts` |
| Screens | `app/tenancy-card.tsx`, `app/next-steps.tsx` |
| Database | `db/migrations/010-trust-gates-lifecycle.sql` (additive) |

Migration 010 also reopens any claim that was approved only because of the address or agent defect.

## Checks

| Check | Result |
|---|---|
| Automated tests | 120 of 120 (was 93) |
| Typecheck and build | Passed |
| PostgreSQL 16 on this machine | Passed: 15 rounds of two simultaneous acceptances, competing requests, and an answer racing a withdrawal. With the lock removed, the check failed in the first round, as it should |
| Browser journey at 1280px and 390px | Passed |
| Database made by the previous version | Opened with its confirmed tenancy and history intact |

Screenshots: `docs/evidence/stage-2/`. To repeat: run the preview on a disposable PostgreSQL database, then `DATABASE_URL=... npx tsx scripts/stage-2-browser.ts`.

**Tests that changed.** One older test submitted an agent's claim with only a registration, which was the defect. It now expects a refusal first. One test counts ten migrations instead of nine.

## Not tested

- Live Google Maps. The flagged location in the browser check came from the injected test verifier.
- The owner's own `.local` database. Copy that folder before the first run.
- Screen readers, and browsers other than Chromium.

## Limits

- Whole units only. Room rentals need a product decision, because two tenants would share one property.
- Once an earlier end date is agreed, it cannot be changed again.
- These records show what both people said. They are not legal notices, and the wording has not had a legal review.
