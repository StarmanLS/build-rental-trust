# Switching to the real MyDigital ID

The app signs people in with OpenID Connect, the method published integrations describe for MyDigital ID. Today it talks to a local stand-in. Going live should mean new settings, not new screens or accounts. **Everything marked "unconfirmed" must be checked against official documents first.** Nothing here has been tested with MyDigital ID.

## 1. Obtain from MyDigital ID

- [ ] Signed business agreement and completed onboarding.
- [ ] Official developer documents, plus test and live access.
- [ ] Issuer address, client ID and client secret, separately for test and live.
- [ ] Our redirect address registered with them, exactly as in the table below.
- [ ] Written permission and rules for using their name, button and logo. Until then the button stays plain text.
- [ ] Answers to these unconfirmed points:
  - Is the user ID (`sub`) permanent, unique and **not** an IC number? The app refuses a user ID that is an IC number, because the user ID is stored.
  - Are the name and IC claims called `nama` and `nric`? Are they in the ID token? The app reads the ID token only.
  - Do they support PKCE (S256), `nonce`, `prompt=login`, the scopes `openid profile`, and the client secret sent in the request body?
  - What do cancel, failure and time-out send back? What are the rules for signing out?

## 2. Settings to change

Set these where the server runs. Never commit them.

| Setting | Value |
|---|---|
| `IDENTITY_PROVIDER` | `mydigitalid` |
| `MYDIGITALID_ISSUER` | Their issuer address, starting with `https://` |
| `MYDIGITALID_CLIENT_ID`, `MYDIGITALID_CLIENT_SECRET` | From onboarding |
| `MYDIGITALID_REDIRECT_URI` | `<our address>/api/auth/callback/mydigitalid` |
| `MYDIGITALID_NAME_CLAIM`, `MYDIGITALID_IC_CLAIM` | Confirmed claim names |

If any setting is missing or wrong, the server refuses to start and says which one. It never falls back to test sign-in.

## 3. Work still needed before real people use it

- [ ] Hosting. The app deliberately runs on this computer only: `server/main.ts` refuses production mode, and `server/api.ts` accepts localhost only.
- [ ] A real email service. Then remove the open `/api/v1/local-mail` page and the `@example.invalid` limit.
- [ ] A new, empty database. Do not carry over fictional people, records or reviewer access.
- [ ] A client-address policy for sign-in limits behind the hosting proxy.
- [ ] Legal and privacy review, and a decision for people without MyDigital ID.

## 4. Test with their test service

- [ ] Sign-in, cancel, failure, time-out, sign-out and switching people on one device.
- [ ] The same person signing in twice reaches the same account.
- [ ] No IC number in the database or server logs. The app already keeps only the user ID and name.
- [ ] The label reads "MyDigital ID sign-in". Signing in still does **not** mark identity as verified. That needs its own decision.

Changing provider signs everyone out. Test people and real people never share an account, because accounts are matched by issuer plus user ID.
