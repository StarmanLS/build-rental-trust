# Stage 4 report: payments, WhatsApp slips, chat, fair decisions and the held deposit

31 December 2026. Branch `stage-4-chat-payments-deposit`, from `main` at `428386b`. All people, homes and money are fictional.

## What works

- **Reviews.** The tenant answers 15 topics about the property and 8 about the surrounding area. The landlord answers 10 about the tenant.
- **Monthly payments.** Every month of the tenancy is listed with its amount, due date and state. The tenant uploads a picture of the slip. The amount, date and bank reference are read from it and compared with the tenancy. A used reference or the same picture is refused. The landlord confirms or rejects.
- **WhatsApp slips.** The tenant links a phone once with a code, then sends the slip picture in the chat. It appears under Payments. On this computer it runs as a practice chat. The real connection is written and switched off.
- **Chat.** Between the two people only. Threats, insults and IC numbers are stopped before sending. Asking to use the deposit as the last months' rent gets an automatic answer.
- **Fair decisions.** Either person opens a case with a claim. The other answers. Fixed rules weigh the saved records and suggest an amount with reasons. A record counts in full only when the other person wrote or confirmed it. Without a price, nothing is suggested. Both can accept, or a person decides.
- **Deposit.** 1 + 1 or 2 + ½ months, held until both people confirm the tenancy is complete. Interest of 1% a year each to tenant, landlord, agency and Rental Trust. Claims are open for 7 days after completion, then the rest is returned.
- **Workflow.** The Overview shows eight steps from confirmed tenancy to reviews, and what needs each person now.

## What "AI" means here

Slip reading runs on this computer with free software. The decision rules are fixed and can be read in `server/judge.ts`. An optional Claude connection is written in `server/ai/claude.ts`: it can help read an unclear slip and put reasons in plainer words. It cannot change an amount. It is off until the owner approves the cost and gives a key.

"Details match" means the slip agrees with the tenancy. It is not proof that money arrived; only the landlord's bank shows that.

## Checks

| Check | Result |
|---|---|
| Automated tests | 155 of 155 (was 137) |
| Typecheck and build | Passed |
| PostgreSQL 16 on this machine | Passed: same picture, bank reference, pay-in, acceptance and payout arriving together each count once |
| Browser journey at 1280px and 390px | Passed: deposit, slips, WhatsApp practice chat, chat, case, payout, reviews, demo people |
| Stage 2 and 3 browser journeys, rerun | Passed at both sizes |
| Database made by the previous version | Opened with tenancies, reviews and history unchanged |

Screenshots: `docs/evidence/stage-4/`.

## Demo

`npm run demo` adds the demo people and starts the app. Choose Mei (tenant), Farid (landlord) or Bright Homes (agency) at sign-in. Run again, it changes nothing.

## Not tested

- Real WhatsApp messages, the live AI connection, and real bank slips. Slip reading was tested on fictional pictures only.
- The owner's own `.local` database. Copy that folder before the first run.
- Screen readers, and browsers other than Chromium.

## Limits

- **Real deposits need a licensed partner.** Taking deposits from the public without a licence is an offence under the Financial Services Act 2013. A licensed bank or trustee must hold the money. The app uses pretend money.
- **The 4% total depends on the partner's rate.** Ordinary savings rates are lower, so the four 1% shares may not be covered.
- A suggested outcome is not a legal ruling. Malaysia has no tenancy tribunal, so either person can still go to court.
- A phone can be linked to one tenancy at a time.
- Word lists miss things and sometimes stop harmless words.
