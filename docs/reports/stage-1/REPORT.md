# Stage 1 report: MyDigital ID sign-in (dummy)

31 December 2026. Branch `stage-1-mydigital-id`, from `main` at `33dce28`.

## What works

- "Continue with MyDigital ID" is the only way in. It opens a local page titled "Test sign-in", which says it is not MyDigital ID.
- Five choices: Aina, Daniel, Unrelated User, Review Officer or a new test person. Cancel, failure and expiry can each be tried.
- First-time setup asks for a contact email and confirms it through the local mailbox, shown on screen.
- An invitation opened while signed out survives sign-in, account switching and first-time setup.
- Sample accounts keep their records. Other accounts made earlier with a password on the same computer appear in the list too.

## How it is built

| Part | File |
|---|---|
| Settings and refusal to start | `server/identity-config.ts` |
| Sign-in rules (Better Auth 1.7.18 generic OAuth) | `server/auth.ts` |
| Local OpenID Connect provider | `server/mock-identity.ts` |
| Sample links, contact email, provider change | `server/identity-accounts.ts` |
| Screens | `app/sign-in.tsx`, `app/test-sign-in/` |
| Database | `db/migrations/009-identity-sign-in.sql` (additive) |

Library defaults that were unsafe here and are now off: joining accounts by matching email, saving the raw ID token (which could hold an IC number), and accepting a token posted straight from a browser. Only the sign-in routes the app uses are reachable.

## Problems found and fixed while testing

1. The guard against IC numbers also refused ordinary random user IDs containing many digits, about 1 in 140. Those people could never have signed in. Now has a regression test.
2. On real PostgreSQL, two people confirming one email at the same moment caused a raw database error. One now succeeds and the other gets a clear message.
3. Headings lost a space on phones ("rental.On"). Fixed, including two older headings.

## Checks

| Check | Result |
|---|---|
| Automated tests | 93 of 93 (was 80) |
| Typecheck and build | Passed |
| Browser journey at 1280px and 390px | Passed on a fresh database and on one with existing records |
| Earlier property review and photo journey | Passed |
| Upgrade of a database made by `33dce28` | Passed: same account, properties and tenancies; old session closed |
| PostgreSQL 16 on this machine | Passed, including simultaneous confirmation |

Screenshots: `docs/evidence/stage-1/`. To repeat: `npm run dev`, then `npx tsx scripts/stage-1-browser.ts`.

**Tests that changed.** The seven password tests were replaced, because passwords no longer exist. The web request tests now sign in through the test provider. One test counted eight migrations and now counts nine.

## Not tested

- The real MyDigital ID service. No credentials or official documents exist yet.
- The owner's own `.local` database. The upgrade was tested on a fresh database made by the old version, not on that file. Copy the `.local` folder before the first run.
- Screen readers, and browsers other than Chromium.
