# Stage 5 report: tenancy agreement, signing and stamping

31 December 2026. Branch `stage-5-agreement-signing-stamping`, from `main` at `15b5f4e`. All people, homes and money are fictional.

## What works

- **Write.** The landlord's side answers a few questions. A plain-English agreement is built from them and from the confirmed tenancy.
- **Agree.** The tenant reads it, signs, or asks for a change. A new version removes earlier signatures.
- **Sign.** Both people sign the exact same words. The server refuses a signature for a version the person has not seen. A signed agreement cannot be edited.
- **PDF.** Both people can download it. In this preview it is marked as fictional.
- **Stamp.** The app shows the last day, the estimated duty and any late penalty, then offers two ways: MyTax by hand with every answer prepared, or a stamping agent. The agent is a practice one for now.
- **Workflow.** Signing and stamping are now two of ten steps on the Overview, with reminders for the person who must act.

The stamping choices are explained in `docs/STAMPING-OPTIONS.md`.

## How it is built

| Part | File |
|---|---|
| Agreement wording and choices | `server/agreement-text.ts` |
| Versions and signatures | `server/agreements.ts` |
| Duty and penalty | `server/stamp-duty.ts` |
| Stamping steps | `server/stamping.ts` |
| Agent connection | `server/stamp-agent.ts` |
| Screens | `app/agreement-panel.tsx` |
| Database | `db/migrations/013-agreements-stamping.sql` (additive) |

One new package: `pdf-lib` 1.17.1, free, for making the PDF on this computer.

## Checks

| Check | Result |
|---|---|
| Automated tests | 167 of 167 (was 155) |
| Typecheck and build | Passed |
| PostgreSQL 16 on this machine | Passed, including both people signing, and both asking for stamping, at the same moment |
| Browser journey at 1280px and 390px | Passed: write, change, sign, PDF, MyTax route, practice agent, demo people |
| Stage 2, 3 and 4 browser journeys, rerun | Passed at both sizes |
| Database made by the previous version | Opened with its records unchanged |

The Stage 2 script now uses the shared tenancy picker on the Agreements page. Screenshots: `docs/evidence/stage-5/`.

## Not tested

- A real MyTax filing, a real certificate, and the real stamping agent.
- The owner's own `.local` database. Copy that folder before the first run.

## Limits

- **The wording has not been checked by a Malaysian lawyer.** It must be before real use.
- A signature is a typed name by a signed-in person. The test sign-in proves nobody's identity.
- "Details match" on a certificate means the number and duty were found on the picture. Only LHDN can confirm that it is genuine.
- Duty is worked out from fixed rent. Rent that changes during the term, or a one-off payment, is not covered.
- Names, addresses and terms must use English or Malay letters.
- A signed agreement cannot yet be renewed or amended in the app.
- The demo adds the new home only when the demo people are first created.
