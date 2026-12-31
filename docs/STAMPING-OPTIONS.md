# Stamping a tenancy agreement: the options, step by step

Read on 31 December 2026. Check again before going live.

## The rules used

- Since 1 January 2026, tenancies are stamped through **e-Duti Setem** in MyTax, and the person works out the duty themselves. ([LHDN guide for tenancies](https://stamps.hasil.gov.my/stamps/files/announcement/1766953180.pdf))
- Duty is charged for each RM250 of a year's rent, or part of it: RM1 up to 1 year, RM3 up to 3 years, RM5 up to 5 years, RM7 above that. The least is RM10. Each extra copy is RM10.
- Stamp within 30 days of signing. Late: RM50 or 10%, whichever is more. More than three months late: RM100 or 20%.

LHDN's own example (RM1,400 for 24 months = RM204) is a test in this project. That example confirms the RM3 rate only. The other rates and the penalties come from stamping guides that agree with each other; LHDN's rate table could not be opened from here.

## The options

| Step | Option | State | What it needs |
|---|---|---|---|
| 1 | **Do it in MyTax yourself.** The app prepares every answer, estimates the duty, and compares the certificate afterwards. | Works now | Nothing |
| 2 | **Send it to a stamping agent automatically.** Price, order, payment link, progress and certificate come back to the app. | Written and tested against a stand-in. Switched off. Practice version works now | An eSetem account, key and webhook secret; approval of the RM50 fee; a public address; real sign-in |
| 3 | **Register the company with LHDN** as a firm or agency and file for customers. | Not built | Company registration in MyTax (Duti Setem, Daftar ID Pengguna), then staff to file |
| 4 | **Direct connection to LHDN.** | Not possible today | LHDN publishes no such connection. Its [bulk upload](https://stamps.hasil.gov.my/stamps/files/announcement/1777970126.pdf) takes general and security documents only, not tenancies. Ask LHDN |

Recommended order: 1 now, 2 when real customers start, then ask LHDN about 3 and 4.

eSetem is a private company, not LHDN. This project has not used its service or checked the company. The connection follows its [published guide](https://esetem.my/en/api/docs/). All of it is in `server/stamp-agent.ts`, so another agent can replace it.

## Switching on option 2

Set these in the server settings, then restart:

```
STAMPING_APPROVED=1
ESETEM_API_KEY=
ESETEM_WEBHOOK_SECRET=
```

In the eSetem dashboard, set the webhook to `https://YOUR-ADDRESS/webhooks/stamping`. If a setting is missing, the app refuses to start and says which one. With the local test sign-in, the practice agent is always used, so fictional agreements never leave this computer.

## Never stored

IC, passport and tax (TIN) numbers. People type them into MyTax or write them on the printed copy.
