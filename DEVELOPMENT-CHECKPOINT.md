# BUILD RENTAL TRUST — Stage 1 checkpoint

31 December 2026. Branch `stage-1-mydigital-id`, from `main` at `33dce28`. Migration 009 is additive; migrations 001 to 008 are unchanged.

**State:** MyDigital ID sign-in works through a local test provider. Passwords are gone from the screens and their endpoints are disabled. Accounts match on issuer plus subject. A contact email is confirmed through the local mailbox. Signing in never changes `identity_status`.

**Unchanged from Prompt 009:** property review and photos work with synthetic files, PDFs stay quarantined, publication still needs a confirmed Google place, and no Maps key, production storage or live AI exists.

**Verified:** 93 of 93 tests, typecheck, isolated build, PostgreSQL smoke check, and browser journeys at 1280px and 390px. See `docs/reports/stage-1/REPORT.md`.

**Run:** `npm run dev`, then [http://localhost:5199/](http://localhost:5199/). Tests sign in through `tests/helpers/mock-sign-in.ts`; browser scripts use `scripts/browser-sign-in.ts`.

**Next:** Stage 2, trust gate fixes and tenancy lifecycle, after this branch is merged.
