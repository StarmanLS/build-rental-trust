# Stage 14 and 15: the full app from a link, and homes to rent

## What was built

**The full app from a link (`link/`).** The whole app runs in a browser, with its own database saved in that browser. Nothing is sent anywhere.

**Homes to rent.**
- Tenants have a Homes page: search, filters, sorting and saved homes. A saved home that is no longer listed says so.
- Each home shows the photo tour by room, the full cost to move in, reviews, and exactly what was checked.
- Landlords have one listing window: ten steps, photos room by room, details, checks, and "What tenants see".
- A home can go online only with reviewed documents, a confirmed location, a photo, and text without phone numbers or links.
- Tenants never receive the unit, street or map position. The server leaves them out.
- A rented home leaves search until it is free again.
- Anyone else can report a home. A reviewer decides with a reason and can take the listing down. A reviewer cannot decide on their own home or their own report.

18 products were studied: `docs/research/LISTINGS-15.md`.

## Defects found and fixed

- No screen had a button to put a home online, and no page showed homes that were online.
- The public list of homes contained the full address and map position.
- Phone photos over 1 MB were refused. They are now made smaller in the browser.
- Money pages opened on a home that had not started yet. They now open on the current home.

## Limits

- "Location confirmed" needs Google Maps, which is not switched on. Until then a landlord's new home cannot go online. The three homes in the starting records use real building positions.
- The units, prices, papers and document reviews in the starting records are made up. The buildings are real and have no link to Rental Trust.
- Those three homes have one real outside photo each. No free photos of rooms were found yet.
- Video, floor plans, price guides and search alerts are not built.
- A tenant cannot ask for a viewing from a home's page yet. That is next.

## Checks

Run on the build machine: all unit tests, typecheck, production build, the PostgreSQL check, every browser journey at 1280 and 390 pixels, and the link at both sizes. Pictures: `docs/evidence/stage-15/`.
