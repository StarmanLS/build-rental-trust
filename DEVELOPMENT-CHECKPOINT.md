# BUILD RENTAL TRUST — Stage 3 checkpoint

31 December 2026. Branch `stage-3-two-way-reviews`, from `main` at `3064911`. Migration 011 is additive; migrations 001 to 010 are unchanged.

**State:** the two people of a completed tenancy can review each other for 14 days. Reviews appear together, can be replied to once, reported, moderated and appealed. Tenant reviews are never public.

**Unchanged:** sign-in uses the local test provider, PDFs stay quarantined, publication still needs a confirmed Google place, and no Maps key, production storage or live AI exists.

**Verified:** 137 of 137 tests, typecheck, isolated build, PostgreSQL check including simultaneous reviews, and browser journeys at 1280px and 390px. See `docs/reports/stage-3/REPORT.md`.

**Run:** `npm run dev`, then [http://localhost:5199/](http://localhost:5199/). For fictional reviews, first run `npm run sample:reviews` with the preview stopped.

**Next:** Stage 4, Rental Passport and controlled sharing, after this branch is merged.
