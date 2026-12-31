# BUILD RENTAL TRUST — known issues at Stage 2

| ID | Severity | Description / impact | Recommended fix | Blocking |
|---|---|---|---|---|
| RT-011 | High | No approved Google Maps credentials/billing; live pin confirmation and publication cannot be accepted. | Configure restricted keys with owner approval; browser verify. | Publication / M1.2A |
| RT-018 | Medium | Live Google provider behavior remains untested. | Test when access is configured. | M1.2A |
| RT-003 | High | Local synthetic evidence/photos lack production malware scanning, secure object storage, retention and key management. PDFs remain quarantined. | Build and security review the production pipeline before real uploads. | Real files |
| RT-020 | High | Independent identity verification remains unavailable. Document review does not establish official ownership. | Add approved identity/registry checks and reviewer safeguards. | Official verification |
| RT-021 | Medium | EXIF/GPS stripping is now implemented, but content scanning and evidentiary photo version policy are absent. | Define retention/version rules and scanner before production use. | Real photos |
| RT-023 | Low | Chrome may log expected 401 after sign-out and 404 after soft-removing a photo as an in-flight image request. No 5xx/page exception occurred in the passing workflow. | Avoid stale image requests if this becomes user-visible. | No |
| RT-014 | High | Historical Prompt 004 source/original DB absent; earlier test claims cannot be reproduced. | Recover a verified backup separately if available. | History gap |
| RT-013 | High | Maintenance and passport remain incomplete. Reviews work, but no screen lets people browse published listings and their reviews. | Follow staged roadmap. | Full product |
| RT-015 | Medium | No approved live AI provider/consent/audit pipeline. | Add a reviewed integration later. | Live AI |
| RT-024 | High | Real MyDigital ID is not connected. Claim names, endpoints and behaviour are unconfirmed. | Complete onboarding, then follow `docs/MYDIGITALID-SWITCHOVER.md`. | Real sign-in |
| RT-025 | Medium | People without MyDigital ID cannot sign in. | Owner decision. | Product |
| RT-026 | Low | A confirmed contact email cannot be changed on screen. | Add a change flow that confirms the new address first. | Real users |
| RT-027 | Low | Unused password hashes from earlier local accounts stay in the local database. No endpoint reads them. | Start real use with a new database. | No |
| RT-028 | Medium | Whole-unit tenancies only. Two tenants renting rooms in one property for the same dates cannot both be confirmed. | Owner decision. | Product |
| RT-029 | Low | An agreed earlier end date cannot be changed again. | Allow a second proposal while ending. | No |
| RT-030 | High | Real deposits cannot be held. The app uses pretend money. | Licensed bank or trustee, and legal advice. | Real money |
| RT-031 | High | Real WhatsApp messages need a business account, a number and a public address. | Owner sets up the account, then switch on. | Real WhatsApp |
| RT-032 | Medium | Slip reading was tested only on fictional pictures. | Test with consented real slips from each bank. | Real slips |
| RT-033 | Low | One phone can be linked to one tenancy at a time. | Let the sender choose the home. | No |
| RT-034 | High | Agreement wording has not been checked by a Malaysian lawyer. | Legal review. | Real agreements |
| RT-035 | High | Automatic stamping was tested only against a stand-in. | Open an agent account, then test one real agreement. | Real stamping |
| RT-036 | Medium | Only the RM3 duty rate was checked against an LHDN document. | Compare the other rates and penalties in MyTax. | Real stamping |
| RT-037 | Low | A signed change may need its own stamp. The app says so but does not stamp it. | Ask LHDN, then add it to stamping. | No |
| RT-038 | Low | The deposit is not topped up when a renewal raises the rent. | Decide with the owner. | No |
| RT-039 | Medium | Photos are kept in the database. | Add file storage before launch. | Real use |
| RT-040 | Low | An old photo from the phone gallery cannot be told from a new one. | Take photos only in a phone app. | No |
| RT-004 | High | Production email and trusted proxy policy incomplete. Sign-in limits share one count for all visitors, because the client address is not trusted yet. | Configure before real users. | Production |
| RT-002 | High | Hosted PostgreSQL and deployment remain unverified. | Validate in deployment stage. | Deployment |
| RT-005/006/007/009 | Medium | Legal/privacy pilot, full handover, broad accessibility/security acceptance and research bundle remain open. | Continue staged roadmap. | Release |

Resolved in Stage 2: review surviving an address change, agents approved without owner authorization, flagged locations with no decision, listing photos not reaching listings, and overlapping confirmed tenancies.

Resolved in Stage 1: password sign-in and recovery removed, so password reset and local MFA no longer apply.

Resolved at Prompt 009: RT-019 browser upload limitation through Playwright and installed Chrome; RT-022 reviewer queue refresh; EXIF portion of RT-021. Prior issue history is preserved in `docs/reports/0008-m12b/` and earlier archives.
