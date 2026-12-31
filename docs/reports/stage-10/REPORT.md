# Stage 10 report: Rental Passport

31 December 2026. Branch `stage-10-passport`, from `main` at `a1d76a8`. All people, homes and money are fictional.

## How it works

1. The Passport tab shows the tenant their own record: identity label, finished tenancies, answered move-in and move-out records, and reviews.
2. To share, the tenant names the reader and the reason, chooses the parts and picks 7, 14 or 30 days. A preview shows exactly what the reader will see.
3. The reader gets a private link or QR code, signs in, and agrees to use it only for this rental decision.
4. The first account to accept is the only one that can open it. The tenant sees who that is and every opening.
5. The tenant can stop it at any time. An open page closes itself within about 15 seconds, and nothing new can be opened at once.

A landlord can ask an invited tenant for a Passport, once. If the tenant declines or does nothing, the landlord sees the same "Not shared".

The tenant can also download a copy of their own data as one file.

## Rules the server keeps

- The preview and the reader's page come from the same code.
- Only towns on a fixed list are shown, so an address cannot slip through.
- Reviews are all or none. If a moderator is checking one, the reader is told that it exists.
- Open disagreements, payments, rent, full addresses and landlords' names are never included.
- Only a fingerprint of the link is stored. The secret part is never sent in a web address.
- The database refuses to change a consent record or the view history.

## Found and fixed on the way

- The QR code was drawn too small to scan. The journey now checks its size, and both codes were read back from the screenshots.
- On a phone, opening a page from a notice left its tab out of sight. Fixed for every page.

## Checks

All run on our own machine, not on GitHub, at the owner's request.

| Check | Result |
|---|---|
| Automated tests | 201 of 201 |
| Typecheck and build | Passed |
| PostgreSQL check, including several people opening one link at once | Passed |
| Older database upgraded with its records kept | Passed |
| Stage 2 to 7, 9 and 10 browser journeys at 1280px and 390px | Passed |

Study: `docs/research/PASSPORT-15.md`. Screenshots: `docs/evidence/stage-10/`.

## Limits

- A reader can still take a screenshot or a photo. The page tells the tenant so.
- A landlord's comment is shown as written, apart from their own name and the home's label. Other private details in it depend on the review check.
- Links point to this computer until the app is hosted, so another phone cannot open one yet.
- A Malaysian lawyer should check consent and sharing before real people use it.
