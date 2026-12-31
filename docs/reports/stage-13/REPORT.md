# Stage 13 report: tenancy agreements for homes and businesses

31 December 2026. Branch `stage-13-tenancy-agreement`, from `main` at `e4c410b`. The buildings are real places. The unit numbers, people, tenancies and money are fictional.

**A Malaysian lawyer has not checked the wording.** It should not be used for a real tenancy until one has.

## How it works

1. The landlord picks a feel on one slider: easy-going, balanced or careful. That fills in every answer.
2. Seven short steps then let them change anything with sliders, counters and choices. The agreement is written beside the questions as they answer.
3. A shop, office, warehouse or factory gets its own questions: business use, opening hours, renovation time, signs, licences, service tax and restoring the place.
4. They can add their own items and rules. Each rule is checked as they type.
5. Both people sign exactly the same words.

## The legal check

- A fixed list of 16 common problems, in English and Malay. It works with no AI.
- Red means the law does not allow it, such as changing the locks or cutting the water. The rule cannot be sent, on the screen or on the server.
- Yellow means a court may refuse it, such as a daily late fee. The two people decide, and the tenant sees the same warning before signing.
- Every finding names the law and offers a lawful wording to use with one tap.
- It does not see everything, and the screen says so.

## AI

- AI advice is built and switched off. It needs the owner's approval, a key and a budget.
- It sees only the typed rule and "home" or "business". Phone numbers and similar details are refused first.
- Its suggested wording goes through the fixed check before anyone sees it.
- Everything AI writes has the same glowing frame and moving orb. Nothing else uses them.

## Favourites and photos

- A heart saves an item or a rule to the person's account, for use in any later agreement.
- A property's cover photo now shows on its cards and beside its agreement. Both people in the tenancy can see current photos. Nobody else can.
- The demo homes use real Malaysian buildings with photos free to use. See `scripts/demo-photos/CREDITS.md`.

## Evidence

Screenshots at 1280 and 390 pixels, and two sample agreements, are in `docs/evidence/stage-13/`. Research is in `docs/research/TENANCY-AGREEMENT-15.md`.

## Still needed

- A lawyer’s review of the wording, and an AI key.
- The AI pictures use a stand-in on our own machine with a fixed reply. No real AI has answered yet.
- There is no page for browsing homes, so homes cannot be saved as favourites yet.

## Checks

All run on our own machine, not on GitHub, at the owner's request.

| Check | Result |
|---|---|
| Automated tests | 221 of 221 |
| Typecheck and build | Passed |
| PostgreSQL check | Passed |
| Stage 2 to 7, 9, 10 and 13 browser journeys, and the full run, at 1280px and 390px | Passed |
