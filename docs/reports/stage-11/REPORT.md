# Stage 11 report: one full run

31 December 2026. Branch `stage-11-full-run`, from `main` at `9a20a01`. All people, homes and money are fictional.

One home was taken through the real screens, from its first listing to a Rental Passport, at 1280px and 390px. The script is `scripts/full-run-browser.ts`.

| Step | Who |
|---|---|
| Add a home and its ownership document | Landlord |
| Check the document | Reviewer |
| Set the terms, invite and confirm | Landlord, tenant |
| Write and sign the agreement, practice stamp | Both |
| Propose, agree and pay in the deposit | Both |
| Photograph the home, accept the record | Landlord, tenant |
| Send a rent slip, mark it received | Tenant, landlord |
| Report, plan and finish a repair | Both |
| Photograph the home again, accept, complete the tenancy | Both |
| Claim for damage, agree on an amount, pay out the deposit | Both |
| Review each other, the home and the area | Both |
| Share the Passport, read it, stop it | Tenant, a new landlord |
| Look for this home without permission | Unrelated person: refused |

The money added up: RM 3,000 went in. RM 650 went to the landlord and RM 2,350 back to the tenant.

## Found and fixed

1. **The chosen home could change by itself.** If another tenancy was confirmed while a landlord was working, the page moved to that home. They could have sent an agreement for the wrong one. The chosen home now stays.
2. **Old information on the page.** A landlord had to reload to see that the tenant had accepted. The app now looks again when a tab is opened or the window comes back.
3. **One failed refresh closed the whole page.** The person's page now stays open.
4. **People at one internet address shared one traffic limit.** A busy office could have blocked itself. Each signed-in person now has their own limit, and each address has a higher one.

Each fault was seen to fail first.

## Checks

All run on our own machine: 202 of 202 tests, typecheck, build, the PostgreSQL check, the full run, and the stage 2 to 7, 9 and 10 browser journeys at both sizes.

## Not in this run

- Renewals, which have their own journey from Stage 6. A single run cannot both renew and finish the same period.
- A moderator's work on a reported review, which is in the Stage 3 journey.
- The whole year happened in one day, so the interest was RM 0.00. Interest over time is covered by the automated tests.
- Real identity, money, stamping, WhatsApp and hosting. These are practice versions or not started.
