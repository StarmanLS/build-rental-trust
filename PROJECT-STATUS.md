# Rental Trust — complete requirement status

Checkpoint 0009 · 24 November 2026. M1.2B local claimant/reviewer/photo workflows browser verified; production verification and storage remain PARTIAL.

Stage 23 · 1 January 2027. Vendor registrations, landlord look-ups and repeat jobs built on local data. See `docs/reports/stage-23/REPORT.md`.

Stages 21 and 22 · 1 January 2027. Letter of offer, yearly rents, service charge and tax lines, direct deposits and vendor jobs built on local data. See `docs/reports/stage-21/REPORT.md`.

Stage 2 · 31 December 2026. Trust gate defects closed and the tenancy lifecycle built, on local synthetic data. MB-10-007 to MB-10-015 moved from NOT STARTED to PARTIAL. See `docs/reports/stage-2/REPORT.md`.

Stage 1 · 31 December 2026. MyDigital ID sign-in works through a local test provider. Seven IDs moved from NOT STARTED to PARTIAL (MB-03-007, MB-07-002, MB-07-005, MB-07-006, MB-08-001, MB-31-001, MB-31-003). Identity verification stays NOT STARTED. See `docs/reports/stage-1/REPORT.md`.

Canonical machine register: `../rental-trust-research/development-plan/requirements.json`. The table retains all 839 existing unique identifiers. This mixed-granularity register includes section contracts and listed clauses; a section contract is not separate completion credit for its child clauses. No ID was added or removed. Prompt 008 moved 20 existing IDs from NOT STARTED to PARTIAL: MB-08-003, MB-08-004, MB-08-005, MB-08-006, MB-08-007, MB-08-008, MB-08-009, MB-08-010, MB-08-011, MB-09-005, MB-09-006, MB-09-007, MB-09-008, MB-09-010, MB-09-012, MB-09-013, MB-09-014, MB-09-015, MB-09-017, MB-09-018. The local workflow implements parts of these contracts, but scanning, independent identity checks, live Maps, production storage remain open. Prompt 009 completed the local Chrome upload/review/photo acceptance path without changing broad status categories.

TESTED 0; IMPLEMENTED — NOT TESTED 17; PARTIAL 81; NOT STARTED 741; BLOCKED 0; TOTAL 839. Broad tested coverage 0.00%. The M1.2B milestone is PARTIAL. Prompt 009 final regression passed 80/80; typecheck and isolated build passed. Chrome uploaded synthetic files and completed claimant, reviewer and photo journeys at desktop and mobile widths. This does not imply production acceptance of broad requirements; live Maps, independent checks and secure storage remain open.

Historical register text and earlier machine snapshots remain preserved in `docs/reports/0001/` through `0007-m12a/`.

## Full register


| ID | Requirement | Implementation | Test status | Evidence / limitation |
|---|---|---|---|---|
| MB-01 | Full section contract, including all prose constraints; see source lines 14–46 | PARTIAL | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-01-001 | Chief Technology Officer | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-01-002 | Product Owner | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-01-003 | Product Manager | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-01-004 | Software Architect | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-01-005 | Full-Stack Engineer | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-01-006 | AI Engineer | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-01-007 | Automation Engineer | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-01-008 | Database Architect | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-01-009 | Cybersecurity Engineer | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-01-010 | Privacy Engineer | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-01-011 | User Experience Designer | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-01-012 | Quality Assurance Engineer | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-01-013 | DevOps Engineer | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-01-014 | Technical Documentation Specialist | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02 | Full section contract, including all prose constraints; see source lines 47–112 | PARTIAL | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-02-001 | RESEARCH-METHODOLOGY.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-002 | GLOBAL-COMPETITOR-RESEARCH.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-003 | MALAYSIAN-MARKET-RESEARCH.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-004 | COMPETITOR-FEATURE-MATRIX.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-005 | CUSTOMER-PAIN-POINTS.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-006 | HUMAN-PSYCHOLOGY-AND-REVIEW-BEHAVIOR.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-007 | COGNITIVE-BIAS-AND-TRUST-RESEARCH.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-008 | REVIEW-SYSTEM-FAIRNESS-DESIGN.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-009 | STATISTICAL-EVIDENCE-REGISTER.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-010 | CUSTOMER-SENTIMENT-ANALYSIS.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-011 | AI-AUTOMATION-OPPORTUNITIES.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-012 | PRIVACY-AND-BLOCKCHAIN-EVALUATION.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-013 | MALAYSIAN-LEGAL-AND-REGULATORY-RESEARCH.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-014 | BUSINESS-MODEL-ANALYSIS.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-015 | UNIQUE-SELLING-PROPOSITIONS.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-016 | USER-JOURNEY-ANALYSIS.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-017 | PRODUCT-STRATEGY.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-018 | MVP-RECOMMENDATION.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-019 | VALIDATION-PLAN.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-020 | PRODUCT-ROADMAP.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-021 | RESEARCH-SOURCES.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-022 | RESEARCH-STATUS.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-023 | Read the research before designing features. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-024 | Identify the strongest verified findings. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-025 | Identify the approved product strategy. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-026 | Identify the recommended first release. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-027 | Identify the highest-value automation opportunities. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-028 | Identify the behavioral science findings. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-029 | Identify Malaysian legal requirements. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-030 | Identify technical recommendations. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-031 | Identify unresolved research questions. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-02-032 | Identify features that research recommends against. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-03 | Full section contract, including all prose constraints; see source lines 113–152 | PARTIAL | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-03-001 | Repository structure | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-03-002 | Existing applications | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-03-003 | Frontend framework | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-03-004 | Backend framework | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-03-005 | Database | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-03-006 | Database migrations | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-03-007 | Authentication | PARTIAL | PARTIAL | Stage 1: OpenID Connect sign-in through a local test provider; real MyDigital ID not connected; Local browser and automated checks at Stage 1; not production accepted |
| MB-03-008 | Existing user roles | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-03-009 | Existing pages | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-03-010 | Existing APIs | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-03-011 | Existing integrations | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-03-012 | Tests | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-03-013 | Environment configuration | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-03-014 | Deployment setup | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-03-015 | Documentation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-03-016 | Known defects | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-03-017 | Existing development progress | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-04 | Full section contract, including all prose constraints; see source lines 153–196 | NOT STARTED | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-04-001 | Tenants | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-04-002 | Landlords | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-04-003 | Property owners | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-04-004 | Property agents | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-04-005 | Property managers | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-04-006 | Corporate rental administrators | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-04-007 | Platform moderators | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-04-008 | Platform administrators | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-04-009 | Create an account. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-04-010 | Verify identity. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-04-011 | Register a property. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-04-012 | Verify ownership or authority. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-04-013 | Establish a verified rental relationship. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-04-014 | Prepare a tenancy agreement. | PARTIAL | PARTIAL | docs/reports/stage-5/REPORT.md; Written from the confirmed tenancy; wording not legally reviewed; local synthetic data only |
| MB-04-015 | Sign the agreement. | PARTIAL | PARTIAL | docs/reports/stage-5/REPORT.md; Typed name by both signed-in people; same exact words; local synthetic data only |
| MB-04-016 | Complete applicable stamping. | PARTIAL | PARTIAL | docs/reports/stage-5/REPORT.md; Prepared MyTax answers; practice agent only; local synthetic data only |
| MB-04-017 | Perform property handover. | PARTIAL | PARTIAL | docs/reports/stage-7/REPORT.md; local fictional data only; photos, not videos |
| MB-04-018 | Track rent payments. | PARTIAL | PARTIAL | docs/reports/stage-4/REPORT.md; Monthly schedule, slips and landlord confirmation; local synthetic data only |
| MB-04-019 | Manage maintenance. | PARTIAL | PARTIAL | docs/reports/stage-9/REPORT.md; local synthetic data only |
| MB-04-020 | Record rental events. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-04-021 | Resolve disputes. | PARTIAL | PARTIAL | docs/reports/stage-4/REPORT.md; Case, answer, suggested outcome, person review; local synthetic data only |
| MB-04-022 | Complete move-out inspection. | PARTIAL | PARTIAL | docs/reports/stage-7/REPORT.md; local fictional data only; photos, not videos |
| MB-04-023 | Settle the deposit. | PARTIAL | PARTIAL | docs/reports/stage-4/REPORT.md; Pretend money only; licensed partner needed; local synthetic data only |
| MB-04-024 | Submit fair reviews. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-04-025 | Build verified rental history. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-04-026 | Share selected rental records with permission. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-05 | Full section contract, including all prose constraints; see source lines 197–242 | NOT STARTED | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-06 | Full section contract, including all prose constraints; see source lines 243–267 | NOT STARTED | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-06-001 | Build working features, not visual demonstrations. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-06-002 | Use one source of truth for important records. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-06-003 | Enter information once and reuse it where permitted. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-06-004 | Automate repetitive tasks. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-06-005 | Use AI only when it adds measurable value. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-06-006 | Use normal software rules when they are more reliable than AI. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-06-007 | Protect private information by default. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-06-008 | Check permissions in the backend. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-06-009 | Record important changes. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-06-010 | Never silently overwrite evidence. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-06-011 | Make important decisions explainable. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-06-012 | Keep humans responsible for high-impact decisions. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-06-013 | Make the platform accessible. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-06-014 | Design for Malaysian users first. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-06-015 | Keep the architecture ready for future international use. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-06-016 | Test features before marking them complete. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-06-017 | Avoid unnecessary technical complexity. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-06-018 | Keep the user experience simple. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-07 | Full section contract, including all prose constraints; see source lines 268–313 | PARTIAL | PARTIAL | ../../rental-trust-app/docs/evidence/CHECKPOINT-2026-11-10.md; Synthetic foundation only; full section acceptance and production validation outstanding |
| MB-07-001 | Registration | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-07-002 | Login | PARTIAL | PARTIAL | Stage 1: "Continue with MyDigital ID" is the only way in; test provider only; Local browser and automated checks at Stage 1; not production accepted |
| MB-07-003 | Logout | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-07-004 | Password reset | NOT STARTED | NOT STARTED | Passwords removed in Stage 1 by owner decision; no reset is needed while MyDigital ID is the only sign-in |
| MB-07-005 | Email verification | PARTIAL | PARTIAL | Stage 1: contact email confirmed through the local mailbox; no real email service; Local browser and automated checks at Stage 1; not production accepted |
| MB-07-006 | Session management | PARTIAL | PARTIAL | Stage 1: sign-out, account switching and sign-out on provider change; no session list for users; Local browser and automated checks at Stage 1; not production accepted |
| MB-07-007 | Account recovery | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-07-008 | Multi-factor authentication where appropriate | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-07-009 | Profile management | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-07-010 | Privacy settings | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-07-011 | Account deletion requests | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-07-012 | Data export requests | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-07-013 | Tenant | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-07-014 | Landlord | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-07-015 | Owner | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-07-016 | Agent | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-07-017 | Property manager | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-07-018 | Corporate administrator | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-07-019 | Moderator | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-07-020 | System administrator | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-08 | Full section contract, including all prose constraints; see source lines 314–358 | NOT STARTED | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-08-001 | Account authentication | PARTIAL | PARTIAL | Stage 1: accounts matched by issuer plus subject; test provider only; Local browser and automated checks at Stage 1; not production accepted |
| MB-08-002 | Identity verification | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-08-003 | Property ownership verification | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-08-004 | Agent authority verification | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-08-005 | Not started | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-08-006 | Pending | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-08-007 | Additional information required | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-08-008 | Verified | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-08-009 | Rejected | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-08-010 | Expired | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-08-011 | Suspended | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-09 | Full section contract, including all prose constraints; see source lines 359–400 | PARTIAL | PARTIAL | ../../rental-trust-app/docs/evidence/CHECKPOINT-2026-11-10.md; Synthetic foundation only; full section acceptance and production validation outstanding |
| MB-09-001 | Property creation | PARTIAL | PARTIAL | Property creation is a private record; mandatory map and independent authority checks remain open. M1.2 browser and domain checks. |
| MB-09-002 | Address information | PARTIAL | PARTIAL | Address saves and edits; address change history and duplicate warnings tested. No Maps consistency check. |
| MB-09-003 | Property type | PARTIAL | PARTIAL | Property type saves in a listing draft; broader verification remains open. |
| MB-09-004 | Unit details | PARTIAL | PARTIAL | Unit and building fields save; photos and location verification remain open. |
| MB-09-005 | Ownership claims | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-09-006 | Agent authority claims | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-09-007 | Property management relationships | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-09-008 | Verification evidence | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-09-009 | Conflicting claims | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-09-010 | Verification status | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-09-011 | Property history | PARTIAL | PARTIAL | Original address stored on edit; full property and location review history remains open. |
| MB-09-012 | Land title | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-09-013 | Strata title | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-09-014 | Sale and Purchase Agreement | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-09-015 | Authorization letter | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-09-016 | Power of Attorney | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-09-017 | Property management agreement | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-09-018 | Company authorization | PARTIAL | PARTIAL | Local claimant/evidence/reviewer path passed Chrome upload and refresh checks in Prompt 009; independent verification, scanning, storage and legal review remain open. |
| MB-10 | Full section contract, including all prose constraints; see source lines 401–437 | PARTIAL | PARTIAL | ../../rental-trust-app/docs/evidence/CHECKPOINT-2026-11-10.md; Synthetic foundation only; full section acceptance and production validation outstanding |
| MB-10-001 | Property | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-10-002 | Landlord | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-10-003 | Tenant | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-10-004 | Agent, where applicable | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-10-005 | Agreement | PARTIAL | PARTIAL | docs/reports/stage-5/REPORT.md; Versions, signatures and PDF; local synthetic data only |
| MB-10-006 | Rental period | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-10-007 | Draft | PARTIAL | PARTIAL | docs/reports/stage-2/REPORT.md; Creator edits or cancels a draft; version increases; local synthetic data only |
| MB-10-008 | Invitation sent | PARTIAL | PARTIAL | docs/reports/stage-2/REPORT.md; Existing invitation, now revoked by cancelling and refused after a change of terms; local synthetic data only |
| MB-10-009 | Pending confirmation | PARTIAL | PARTIAL | docs/reports/stage-2/REPORT.md; Requests on a confirmed tenancy show as awaiting response until the other person answers; local synthetic data only |
| MB-10-010 | Verification required | PARTIAL | PARTIAL | docs/reports/stage-2/REPORT.md; Property claim checks exist; a tenancy is not held for independent verification; local synthetic data only |
| MB-10-011 | Active | PARTIAL | PARTIAL | docs/reports/stage-2/REPORT.md; Calculated from the start date in Malaysia time; local synthetic data only |
| MB-10-012 | Ending | PARTIAL | PARTIAL | docs/reports/stage-2/REPORT.md; Both people agree an earlier end date; local synthetic data only |
| MB-10-013 | Completed | PARTIAL | PARTIAL | docs/reports/stage-2/REPORT.md; Both people confirm on or after the end date; local synthetic data only |
| MB-10-014 | Disputed | PARTIAL | PARTIAL | docs/reports/stage-2/REPORT.md; Separate open or resolved record; state and access unchanged; local synthetic data only |
| MB-10-015 | Cancelled | PARTIAL | PARTIAL | docs/reports/stage-2/REPORT.md; Draft at once; confirmed only with agreement before the start date; local synthetic data only |
| MB-11 | Full section contract, including all prose constraints; see source lines 438–532 | NOT STARTED | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-11-001 | Negativity bias | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Worded topics and a right of reply; no single score; local synthetic data only |
| MB-11-002 | Selection bias | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-11-003 | Extreme experience bias | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-11-004 | Confirmation bias | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-11-005 | Anchoring bias | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-11-006 | Recency bias | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-11-007 | Retaliation | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Blind window and publication together; local synthetic data only |
| MB-11-008 | Power imbalance | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-11-009 | Fake reviews | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Only the two parties of a completed tenancy; local synthetic data only |
| MB-11-010 | Rating inflation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-11-011 | Small sample sizes | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; No averages below three reviews; counts always shown; local synthetic data only |
| MB-11-012 | Review manipulation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-11-013 | Two-way reviews | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Both sides; local synthetic data only |
| MB-11-014 | Independent submission | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Never reveals that the other person has written; local synthetic data only |
| MB-11-015 | Review deadlines | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; 14 days, Asia/Kuala_Lumpur; local synthetic data only |
| MB-11-016 | Simultaneous publication | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Published together, or alone after the window; local synthetic data only |
| MB-11-017 | Structured questions | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Five worded steps and “Not applicable”; local synthetic data only |
| MB-11-018 | Written feedback | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Optional, checked before publication; local synthetic data only |
| MB-11-019 | Evidence references | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Shown only as “Linked to a tenancy record”; local synthetic data only |
| MB-11-020 | Right of reply | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; One reply each; local synthetic data only |
| MB-11-021 | Appeals | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Once, to a different moderator; local synthetic data only |
| MB-11-022 | Moderation | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Reasons and history kept; own tenancies refused; local synthetic data only |
| MB-11-023 | Review corrections | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Editable until publication; visible redaction only; local synthetic data only |
| MB-11-024 | Communication | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Review topic; local synthetic data only |
| MB-11-025 | Maintenance response | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Review topic; local synthetic data only |
| MB-11-026 | Agreement clarity | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Review topic; local synthetic data only |
| MB-11-027 | Property accuracy | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Review topic; local synthetic data only |
| MB-11-028 | Deposit handling | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Review topic; local synthetic data only |
| MB-11-029 | Communication | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Review topic; local synthetic data only |
| MB-11-030 | Property care | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Review topic; local synthetic data only |
| MB-11-031 | Agreement compliance | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Review topic; local synthetic data only |
| MB-11-032 | Handover cooperation | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Review topic; local synthetic data only |
| MB-11-033 | Property condition | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Review topic; local synthetic data only |
| MB-11-034 | Listing accuracy | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Review topic; local synthetic data only |
| MB-11-035 | Facilities | PARTIAL | PARTIAL | docs/reports/stage-3/REPORT.md; Review topic; local synthetic data only |
| MB-11-036 | Maintenance history | PARTIAL | PARTIAL | docs/reports/stage-9/REPORT.md; local synthetic data only |
| MB-12 | Full section contract, including all prose constraints; see source lines 533–568 | NOT STARTED | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-12-001 | Identity verification status | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-12-002 | Number of verified tenancies | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-12-003 | Completed tenancy history | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-12-004 | Rental duration | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-12-005 | Verified references | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-12-006 | Relevant agreement records | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-12-007 | Payment history where properly verified | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-12-008 | Property handover records | PARTIAL | PARTIAL | docs/reports/stage-7/REPORT.md; local fictional data only; photos, not videos |
| MB-12-009 | Review history | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-12-010 | Dispute status where lawful and appropriate | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-12-011 | Private records | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-12-012 | Selected sharing | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-12-013 | Time-limited links | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-12-014 | Revocable access | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-12-015 | Sharing history | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-12-016 | Consent records | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-13 | Full section contract, including all prose constraints; see source lines 569–614 | PARTIAL | PARTIAL | ../../rental-trust-app/docs/evidence/CHECKPOINT-2026-11-10.md; Local synthetic evidence versions/pairing only. Signing, scanning, official stamping review and production storage are not implemented. |
| MB-13-001 | Agreement templates | PARTIAL | PARTIAL | docs/reports/stage-5/REPORT.md; One plain-English template with choices; local synthetic data only |
| MB-13-002 | Property details | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-13-003 | Landlord details | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-13-004 | Tenant details | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-13-005 | Rental amount | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-13-006 | Deposit amount | PARTIAL | PARTIAL | docs/reports/stage-4/REPORT.md; Deposit plan and amount on the tenancy; local synthetic data only |
| MB-13-007 | Rental period | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-13-008 | Payment dates | PARTIAL | PARTIAL | docs/reports/stage-4/REPORT.md; Due dates for each month; local synthetic data only |
| MB-13-009 | Maintenance responsibilities | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-13-010 | Utilities | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-13-011 | Property rules | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-13-012 | Termination clauses | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-13-013 | Renewal clauses | PARTIAL | PARTIAL | docs/reports/stage-6/REPORT.md; wording not checked by a lawyer; local fictional data only |
| MB-13-014 | Additional conditions | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-13-015 | Supporting documents | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-13-016 | Drafts | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-13-017 | Version history | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-13-018 | Amendments | PARTIAL | PARTIAL | docs/reports/stage-6/REPORT.md; wording not checked by a lawyer; local fictional data only |
| MB-13-019 | Approval workflow | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-13-020 | Electronic signing | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-13-021 | Signed document storage | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-13-022 | Agreement status | PARTIAL | PARTIAL | docs/reports/stage-5/REPORT.md; Offered, signed or replaced; local synthetic data only |
| MB-14 | Full section contract, including all prose constraints; see source lines 615–644 | PARTIAL | PARTIAL | ../../rental-trust-app/docs/evidence/CHECKPOINT-2026-11-10.md; Local synthetic evidence versions/pairing only. Signing, scanning, official stamping review and production storage are not implemented. |
| MB-14-001 | Agreement readiness checks | PARTIAL | PARTIAL | docs/reports/stage-5/REPORT.md; Both signatures needed before stamping; local synthetic data only |
| MB-14-002 | Required information checks | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-14-003 | Duty estimation where supported | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-14-004 | Submission preparation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-14-005 | Submission status | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-14-006 | Payment status | PARTIAL | PARTIAL | docs/reports/stage-4/REPORT.md; State for each month; local synthetic data only |
| MB-14-007 | Official reference numbers | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-14-008 | Official certificate storage | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-14-009 | Stamping history | PARTIAL | PARTIAL | docs/reports/stage-5/REPORT.md; One stamping record for each signed agreement; local synthetic data only |
| MB-15 | Full section contract, including all prose constraints; see source lines 645–695 | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-15-001 | Entrance | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-15-002 | Unit number | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-15-003 | Main door | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-15-004 | Locks | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-15-005 | Keys | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-15-006 | Access cards | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-15-007 | Parking cards | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-15-008 | Living room | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-15-009 | Bedrooms | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-15-010 | Bathrooms | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-15-011 | Kitchen | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-15-012 | Furniture | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-15-013 | Appliances | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-15-014 | Existing damage | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-15-015 | Water meter | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-15-016 | Electricity meter | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-15-017 | Other relevant items | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-15-018 | Review the handover | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-15-019 | Confirm received items | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-15-020 | Confirm property condition | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-15-021 | Report missing items | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-15-022 | Report existing damage | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-15-023 | Add evidence | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-15-024 | Request corrections | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-15-025 | Confirm or dispute the handover | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-16 | Full section contract, including all prose constraints; see source lines 696–726 | NOT STARTED | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-16-001 | Organize photos | PARTIAL | PARTIAL | docs/reports/stage-7/REPORT.md; local fictional data only; photos, not videos |
| MB-16-002 | Identify rooms | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-16-003 | Identify appliances | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-16-004 | Detect possible damage | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-16-005 | Compare move-in and move-out images | PARTIAL | PARTIAL | docs/reports/stage-7/REPORT.md; local fictional data only; photos, not videos |
| MB-16-006 | Identify possible missing items | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-16-007 | Extract meter readings | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-16-008 | Prepare condition summaries | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17 | Full section contract, including all prose constraints; see source lines 727–778 | NOT STARTED | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-17-001 | Expected rent | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-002 | Due dates | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-003 | Payment amounts | PARTIAL | PARTIAL | docs/reports/stage-4/REPORT.md; Read from the slip or confirmed by the landlord; local synthetic data only |
| MB-17-004 | Partial payments | PARTIAL | PARTIAL | docs/reports/stage-4/REPORT.md; Part-paid months; local synthetic data only |
| MB-17-005 | Payment methods | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-006 | Receipts | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-007 | Transaction references | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-008 | Payment confirmation | PARTIAL | PARTIAL | docs/reports/stage-4/REPORT.md; Landlord confirms or rejects; local synthetic data only |
| MB-17-009 | Overdue records | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-010 | Refunds | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-011 | Disputes | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-012 | Payment history | PARTIAL | PARTIAL | docs/reports/stage-4/REPORT.md; Slips and months listed; local synthetic data only |
| MB-17-013 | Upcoming | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-014 | Due | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-015 | Pending | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-016 | Partially paid | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-017 | Paid | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-018 | Overdue | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-019 | Disputed | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-020 | Refunded | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-021 | Cancelled | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-022 | Landlord confirmation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-023 | Approved payment gateway | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-024 | Approved bank integration | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-17-025 | Approved financial service provider | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18 | Full section contract, including all prose constraints; see source lines 779–823 | NOT STARTED | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-18-001 | Report a problem | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-002 | Upload photos or videos | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-003 | Describe the issue | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-004 | Indicate urgency | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-005 | Track progress | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-006 | Communicate with the responsible party | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-007 | Review requests | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-008 | Assign work | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-009 | Request quotations | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-010 | Approve repairs | PARTIAL | PARTIAL | docs/reports/stage-9/REPORT.md; local synthetic data only |
| MB-18-011 | Track costs | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-012 | Record completion | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-013 | Upload repair evidence | PARTIAL | PARTIAL | docs/reports/stage-9/REPORT.md; local synthetic data only |
| MB-18-014 | Close requests | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-015 | New | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-016 | Acknowledged | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-017 | Inspection required | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-018 | Quotation requested | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-019 | Awaiting approval | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-020 | Approved | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-021 | In progress | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-022 | Completed | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-023 | Disputed | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-18-024 | Cancelled | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-19 | Full section contract, including all prose constraints; see source lines 824–859 | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-19-001 | Final inspection | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-19-002 | Photos and videos | PARTIAL | PARTIAL | docs/reports/stage-7/REPORT.md; local fictional data only; photos, not videos |
| MB-19-003 | Key returns | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-19-004 | Access card returns | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-19-005 | Meter readings | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-19-006 | Missing items | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-19-007 | Damage reports | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-19-008 | Maintenance history | PARTIAL | PARTIAL | docs/reports/stage-9/REPORT.md; local synthetic data only |
| MB-19-009 | Utility balances | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-19-010 | Deposit calculations | PARTIAL | PARTIAL | docs/reports/stage-4/REPORT.md; Fixed rules and four interest shares; local synthetic data only |
| MB-19-011 | Proposed deductions | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-19-012 | Supporting evidence | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-19-013 | Tenant responses | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-19-014 | Refund records | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-19-015 | Disputes | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-20 | Full section contract, including all prose constraints; see source lines 860–917 | NOT STARTED | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-20-001 | Deposit deductions | PARTIAL | PARTIAL | docs/reports/stage-4/REPORT.md; Only by an accepted or decided case; local synthetic data only |
| MB-20-002 | Property damage | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-003 | Rent payments | PARTIAL | PARTIAL | docs/reports/stage-4/REPORT.md; Slips and months; local synthetic data only |
| MB-20-004 | Maintenance | PARTIAL | PARTIAL | docs/reports/stage-9/REPORT.md; local synthetic data only |
| MB-20-005 | Keys | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-006 | Access cards | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-007 | Utilities | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-008 | Agreement clauses | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-009 | Handover condition | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-010 | Reviews | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-011 | Tenancy agreement | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-012 | Agreement versions | PARTIAL | PARTIAL | docs/reports/stage-5/REPORT.md; Each version kept; local synthetic data only |
| MB-20-013 | Handover records | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-014 | Payment records | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-015 | Maintenance history | PARTIAL | PARTIAL | docs/reports/stage-9/REPORT.md; local synthetic data only |
| MB-20-016 | Photos | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-017 | Videos | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-018 | Relevant communication | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-019 | Dispute evidence | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-020 | Case summary | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-021 | Timeline | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-022 | Relevant agreement clauses | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-023 | Supporting evidence | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-024 | Conflicting evidence | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-025 | Missing evidence | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-026 | Questions requiring clarification | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-027 | Possible next steps | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-028 | Decide guilt | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-029 | Make final legal judgments | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-030 | Automatically award money | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-031 | Automatically deduct deposits | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-032 | Declare someone dishonest | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-033 | Create public blacklists | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-20-034 | Publish allegations without review | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21 | Full section contract, including all prose constraints; see source lines 918–1000 | NOT STARTED | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-21-001 | Status changes | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-002 | Due dates | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-003 | Reminders | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-004 | Notifications | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-005 | Permission checks | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-006 | Payment schedules | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-007 | Required field validation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-008 | Workflow transitions | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-009 | Document extraction | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-010 | Text summaries | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-011 | Draft preparation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-012 | Image analysis | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-013 | Classification | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-014 | Missing information detection | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-015 | Natural language assistance | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-016 | Evidence organization | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-017 | Identity verification exceptions | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-018 | Property ownership conflicts | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-019 | Serious review disputes | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-020 | Deposit disagreements | PARTIAL | PARTIAL | docs/reports/stage-4/REPORT.md; Decided by a person when either asks; local synthetic data only |
| MB-21-021 | Legal disputes | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-022 | High-impact account restrictions | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-023 | Sensitive data disclosure | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-024 | Model configuration | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-025 | Prompt versioning | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-026 | Structured outputs | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-027 | Input validation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-028 | Output validation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-029 | Usage monitoring | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-030 | Cost tracking | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-031 | Error handling | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-032 | Retry rules | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-033 | Audit records | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-034 | Human review | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-21-035 | Evaluation tests | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-22 | Full section contract, including all prose constraints; see source lines 1001–1036 | NOT STARTED | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-22-001 | Role-based permissions | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-22-002 | Resource-level permissions | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-22-003 | Data minimization | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-22-004 | Encryption in transit | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-22-005 | Encryption at rest | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-22-006 | Secure document storage | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-22-007 | Private file access | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-22-008 | Time-limited document links | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-22-009 | Consent management | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-22-010 | Access history | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-22-011 | Audit logs | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-22-012 | Data retention rules | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-22-013 | Data correction requests | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-22-014 | Data export requests | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-22-015 | Data deletion requests where legally allowed | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-22-016 | Secure backups | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-22-017 | Incident monitoring | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-23 | Full section contract, including all prose constraints; see source lines 1037–1063 | NOT STARTED | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-23-001 | PostgreSQL | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-23-002 | Private encrypted object storage | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-23-003 | Document hashes | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-23-004 | Digital signatures | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-23-005 | Append-only audit records | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-23-006 | Tamper-evident logs | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-24 | Full section contract, including all prose constraints; see source lines 1064–1089 | NOT STARTED | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-24-001 | Request registration | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-24-002 | Requester verification | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-24-003 | Legal basis review | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-24-004 | Scope review | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-24-005 | Internal approval | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-24-006 | Legal review where necessary | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-24-007 | Limited disclosure | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-24-008 | Disclosure records | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-24-009 | User notification where legally permitted | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25 | Full section contract, including all prose constraints; see source lines 1090–1150 | PARTIAL | PARTIAL | ../../rental-trust-app/docs/evidence/CHECKPOINT-2026-11-10.md; Synthetic foundation only; full section acceptance and production validation outstanding |
| MB-25-001 | Next.js | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25-002 | React | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25-003 | TypeScript | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25-004 | Tailwind CSS | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25-005 | NestJS | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25-006 | TypeScript | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25-007 | REST Application Programming Interface (API) | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25-008 | OpenAPI documentation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25-009 | PostgreSQL | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25-010 | Prisma Object-Relational Mapper | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25-011 | Private object storage | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25-012 | Secure upload handling | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25-013 | Signed access links | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25-014 | Document metadata | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25-015 | File hashes | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25-016 | Notifications | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25-017 | Document processing | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25-018 | AI analysis | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25-019 | Scheduled reminders | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-25-020 | Report generation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26 | Full section contract, including all prose constraints; see source lines 1151–1220 | PARTIAL | PARTIAL | ../../rental-trust-app/docs/evidence/CHECKPOINT-2026-11-10.md; Synthetic foundation only; full section acceptance and production validation outstanding |
| MB-26-001 | Users | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-002 | User roles | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-003 | Profiles | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-004 | Identity verification | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-005 | Properties | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-006 | Property claims | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-007 | Ownership evidence | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-008 | Agent authorization | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-009 | Tenancies | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-010 | Tenancy participants | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-011 | Agreements | PARTIAL | PARTIAL | docs/reports/stage-5/REPORT.md; agreements table; local synthetic data only |
| MB-26-012 | Agreement versions | PARTIAL | PARTIAL | docs/reports/stage-5/REPORT.md; agreements table; local synthetic data only |
| MB-26-013 | Signatures | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-014 | Stamping requests | PARTIAL | PARTIAL | docs/reports/stage-5/REPORT.md; stampings table; local synthetic data only |
| MB-26-015 | Stamping certificates | PARTIAL | PARTIAL | docs/reports/stage-5/REPORT.md; Picture, number and comparison; local synthetic data only |
| MB-26-016 | Handovers | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-017 | Handover items | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-018 | Handover evidence | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-019 | Condition reports | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-020 | Rental payments | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-021 | Payment verifications | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-022 | Maintenance requests | PARTIAL | PARTIAL | docs/reports/stage-9/REPORT.md; local synthetic data only |
| MB-26-023 | Maintenance updates | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-024 | Move-out inspections | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-025 | Deposit settlements | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-026 | Deposit deductions | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-027 | Reviews | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-028 | Review responses | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-029 | Review disputes | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-030 | Moderation decisions | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-031 | Rental passports | PARTIAL | PARTIAL | docs/reports/stage-10/REPORT.md; local synthetic data only |
| MB-26-032 | Sharing permissions | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-033 | Dispute cases | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-034 | Dispute evidence | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-035 | AI reports | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-036 | Documents | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-037 | Document hashes | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-038 | Privacy consents | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-039 | Data access requests | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-040 | Disclosure records | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-041 | Notifications | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-042 | Audit events | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-043 | Unique identifiers | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-044 | Foreign keys | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-045 | Constraints | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-046 | Indexes | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-047 | Transactions | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-048 | Migrations | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-049 | Audit fields | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-26-050 | Data retention rules | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-27 | Full section contract, including all prose constraints; see source lines 1221–1253 | PARTIAL | PARTIAL | ../../rental-trust-app/docs/evidence/CHECKPOINT-2026-11-10.md; Synthetic foundation only; full section acceptance and production validation outstanding |
| MB-27-001 | Authentication | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-27-002 | Authorization | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-27-003 | Input validation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-27-004 | Standard error responses | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-27-005 | Pagination | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-27-006 | Filtering | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-27-007 | Sorting | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-27-008 | Rate limiting | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-27-009 | Audit logging | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-27-010 | API documentation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28 | Full section contract, including all prose constraints; see source lines 1254–1321 | PARTIAL | PARTIAL | ../../rental-trust-app/docs/evidence/CHECKPOINT-2026-11-10.md; Synthetic foundation only; full section acceptance and production validation outstanding |
| MB-28-001 | Home | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-002 | How it works | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-003 | For tenants | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-004 | For landlords | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-005 | For agents | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-006 | Property verification | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-007 | Rental trust | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-008 | Pricing | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-009 | Help | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-010 | Login | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-011 | Register | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-012 | Overview | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-013 | Profile | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-014 | Verification | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-015 | Properties | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-016 | Tenancies | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-017 | Agreements | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-018 | Payments | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-019 | Handovers | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-020 | Maintenance | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-021 | Reviews | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-022 | Disputes | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-023 | Rental history | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-024 | Documents | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-025 | Notifications | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-28-026 | Privacy settings | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-29 | Full section contract, including all prose constraints; see source lines 1322–1358 | NOT STARTED | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-29-001 | Verification requests | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-29-002 | Tenancy invitations | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-29-003 | Agreement approvals | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-29-004 | Signature requests | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-29-005 | Stamping updates | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-29-006 | Handover tasks | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-29-007 | Rent reminders | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-29-008 | Payment confirmation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-29-009 | Maintenance updates | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-29-010 | Review invitations | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-29-011 | Dispute updates | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-29-012 | Deposit settlement | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-29-013 | In-app notifications | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-29-014 | Email | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-29-015 | Future approved messaging integrations | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-30 | Full section contract, including all prose constraints; see source lines 1359–1387 | NOT STARTED | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-30-001 | User management | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-30-002 | Verification review | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-30-003 | Property claim review | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-30-004 | Agent authority review | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-30-005 | Review moderation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-30-006 | Dispute administration | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-30-007 | Abuse reports | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-30-008 | Security monitoring | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-30-009 | Audit review | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-30-010 | Platform configuration | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31 | Full section contract, including all prose constraints; see source lines 1388–1430 | PARTIAL | PARTIAL | ../../rental-trust-app/docs/evidence/CHECKPOINT-2026-11-10.md; Synthetic foundation only; full section acceptance and production validation outstanding |
| MB-31-001 | Secure authentication | PARTIAL | PARTIAL | Stage 1: state, nonce, PKCE, signed token checks and production lockout of the test provider; Local browser and automated checks at Stage 1; not production accepted |
| MB-31-002 | Multi-factor authentication where appropriate | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-003 | Session protection | PARTIAL | PARTIAL | Stage 1: database sessions, 8-hour limit, sign-out revokes; hosted cookie and proxy policy open; Local browser and automated checks at Stage 1; not production accepted |
| MB-31-004 | Backend authorization | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-005 | Input validation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-006 | Secure file uploads | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-007 | Malware scanning controls | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-008 | Rate limiting | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-009 | Secret management | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-010 | Encryption | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-011 | Secure error handling | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-012 | Dependency security checks | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-013 | Security event logging | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-014 | Backup and recovery | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-015 | Access review | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-016 | Vulnerability testing | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-017 | Unauthorized access | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-018 | Broken object-level authorization | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-019 | Injection attacks | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-020 | Cross-site scripting | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-021 | Cross-site request forgery | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-022 | Insecure file access | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-023 | Privilege escalation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-024 | Sensitive data exposure | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-31-025 | Prompt injection in AI workflows | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-32 | Full section contract, including all prose constraints; see source lines 1431–1470 | PARTIAL | PARTIAL | ../../rental-trust-app/docs/evidence/CHECKPOINT-2026-11-10.md; Synthetic foundation only; full section acceptance and production validation outstanding |
| MB-33 | Full section contract, including all prose constraints; see source lines 1471–1509 | PARTIAL | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-33-001 | NOT STARTED | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-33-002 | PARTIAL | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-33-003 | IMPLEMENTED — NOT TESTED | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-33-004 | TESTED | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-33-005 | BLOCKED | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-33-006 | Requirement identifier | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-33-007 | Feature | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-33-008 | Description | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-33-009 | Research source | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-33-010 | Priority | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-33-011 | Dependencies | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-33-012 | Implementation status | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-33-013 | Test status | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-33-014 | Known issues | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-33-015 | Evidence of completion | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-34 | Full section contract, including all prose constraints; see source lines 1510–1539 | PARTIAL | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-34-001 | Research finding | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-34-002 | Source document | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-34-003 | Evidence strength | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-34-004 | User problem | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-34-005 | Proposed feature | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-34-006 | Business value | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-34-007 | Risk | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-34-008 | Priority | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-34-009 | Implementation requirement | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-34-010 | Test requirement | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-34-011 | Success measure | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35 | Full section contract, including all prose constraints; see source lines 1540–1633 | PARTIAL | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-35-001 | Inspect repository | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-002 | Read research | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-003 | Review existing code | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-004 | Confirm architecture | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-005 | Create requirement traceability | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-006 | Prepare database design | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-007 | Prepare security design | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-008 | Prepare implementation plan | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-009 | Authentication | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-010 | User profiles | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-011 | User roles | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-012 | Identity verification workflow | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-013 | Property registry | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-014 | Property verification workflow | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-015 | Verified tenancy relationships | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-016 | Basic administration | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-017 | Research-based review system | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-018 | Review invitations | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-019 | Two-way reviews | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-020 | Moderation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-021 | Appeals | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-022 | Verified rental history | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-023 | User-controlled sharing | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-024 | Agreement preparation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-025 | Agreement versions | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-026 | Electronic signatures | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-027 | Stamping support | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-028 | Secure document storage | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-029 | Guided evidence capture | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-030 | Tenant confirmation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-031 | Handover reports | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-032 | Condition records | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-033 | AI-assisted analysis where approved | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-034 | Rent tracking | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-035 | Payment verification | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-036 | Reminders | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-037 | Maintenance | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-038 | Notifications | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-039 | Move-out inspection | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-040 | Condition comparison | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-041 | Deposit settlement | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-042 | Dispute management | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-043 | AI dispute assistant | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-044 | AI document processing | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-045 | AI workflow assistants | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-046 | Property management automation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-047 | Advanced reporting | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-048 | Approved integrations | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-049 | Android application | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-050 | iOS application | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-051 | Internationalization | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-052 | Additional markets | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-35-053 | Enterprise integrations | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-36 | Full section contract, including all prose constraints; see source lines 1634–1663 | PARTIAL | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-36-001 | README.md | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-36-002 | PROJECT-STATUS.md | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-36-003 | IMPLEMENTATION-PLAN.md | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-36-004 | PRODUCT-REQUIREMENTS.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-36-005 | RESEARCH-TO-REQUIREMENTS.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-36-006 | ARCHITECTURE.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-36-007 | DATABASE-SCHEMA.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-36-008 | API-DOCUMENTATION.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-36-009 | SECURITY-REQUIREMENTS.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-36-010 | PRIVACY-REQUIREMENTS.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-36-011 | AI-REQUIREMENTS.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-36-012 | REVIEW-FAIRNESS-DESIGN.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-36-013 | TEST-PLAN.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-36-014 | USER-ACCEPTANCE-TESTS.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-36-015 | DEPLOYMENT-GUIDE.md | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-36-016 | CHANGELOG.md | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-36-017 | KNOWN-ISSUES.md | PARTIAL | PARTIAL | ../../rental-trust-app/docs/reports/0001/DEVELOPMENT-REPORT.md; Synthetic handover/reporting slice only; full source requirement acceptance remains incomplete |
| MB-37 | Full section contract, including all prose constraints; see source lines 1664–1738 | PARTIAL | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-37-001 | User journey | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-37-002 | Business rules | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-37-003 | Database changes | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-37-004 | API requirements | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-37-005 | Security requirements | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-37-006 | Privacy requirements | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-37-007 | AI requirements | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-37-008 | Test requirements | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-38 | Full section contract, including all prose constraints; see source lines 1739–1763 | PARTIAL | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-38-001 | The user interface works. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-38-002 | The backend logic works. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-38-003 | Data is stored correctly. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-38-004 | Data can be retrieved correctly. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-38-005 | Permissions are enforced. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-38-006 | Invalid inputs are handled. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-38-007 | Expected errors are handled. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-38-008 | Important events are recorded. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-38-009 | Relevant automated tests pass. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-38-010 | Required manual tests pass. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-38-011 | Documentation is updated. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-38-012 | No known critical defect remains. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-39 | Full section contract, including all prose constraints; see source lines 1764–1795 | PARTIAL | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-39-001 | Cloud costs | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-39-002 | Database costs | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-39-003 | File storage costs | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-39-004 | AI token usage | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-39-005 | AI processing costs | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-39-006 | Verification provider costs | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-39-007 | Notification costs | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-39-008 | Payment provider costs | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-39-009 | Background job costs | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-40 | Full section contract, including all prose constraints; see source lines 1796–1819 | NOT STARTED | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-40-001 | Corporate rental management | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-40-002 | Student housing management | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-40-003 | Property manager portfolios | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-40-004 | Advanced tenant screening | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-40-005 | Approved financial integrations | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-40-006 | Automated rental collection | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-40-007 | Service provider marketplace | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-40-008 | Advanced AI property inspections | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-40-009 | Verified professional references | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-40-010 | International rental history | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-40-011 | Advanced privacy-preserving verification | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-40-012 | Enterprise reporting | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-40-013 | Third-party APIs | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41 | Full section contract, including all prose constraints; see source lines 1820–1847 | NOT STARTED | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-41-001 | Ignore completed research. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-002 | Restart research without a specific reason. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-003 | Overwrite working code without justification. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-004 | Reset or delete production data. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-005 | Create fake verification results. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-006 | Create fake payment confirmations. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-007 | Create fake government integrations. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-008 | Create fake stamping certificates. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-009 | Publish unverified allegations as facts. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-010 | Create an automatic public blacklist. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-011 | Let AI make final legal decisions. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-012 | Let AI automatically deduct deposits. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-013 | Expose private documents. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-014 | Skip backend permission checks. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-015 | Implement blockchain without an approved reason. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-016 | Claim legal compliance without suitable review. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-017 | Claim testing is complete when tests have not passed. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-018 | Hide known defects. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-019 | Add unnecessary dependencies. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-020 | Build disconnected demonstration features. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-41-021 | Make destructive changes without approval. | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-42 | Full section contract, including all prose constraints; see source lines 1848–1882 | PARTIAL | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-42-001 | Inspect the entire existing repository. | PARTIAL | NOT STARTED | CURRENT-STATE-ASSESSMENT.md; inventory completed, not a line-by-line unrelated code audit; Planning deliverable only; owner review pending |
| MB-42-002 | Locate and read the completed research. | IMPLEMENTED — NOT TESTED | NOT STARTED | SOURCE-INVENTORY.json; all 24 reports read; Planning deliverable only; owner review pending |
| MB-42-003 | Identify the approved product strategy. | IMPLEMENTED — NOT TESTED | NOT STARTED | ../validation/APPROVAL-RECORD.md; explicit owner approval 2026-11-09; Owner approved staged direction; validation and development gates remain conditional |
| MB-42-004 | Identify the strongest Unique Selling Propositions. | PARTIAL | NOT STARTED | RESEARCH-TO-REQUIREMENTS.md; strongest hypotheses identified, not validated USPs; Planning deliverable only; owner review pending |
| MB-42-005 | Identify the recommended first release. | IMPLEMENTED — NOT TESTED | NOT STARTED | PRODUCT-REQUIREMENTS.md; conditional research recommendation; Planning deliverable only; owner review pending |
| MB-42-006 | Review the existing software architecture. | IMPLEMENTED — NOT TESTED | NOT STARTED | CURRENT-STATE-ASSESSMENT.md; no rental application found; Planning deliverable only; owner review pending |
| MB-42-007 | Review the existing database. | IMPLEMENTED — NOT TESTED | NOT STARTED | CURRENT-STATE-ASSESSMENT.md; unrelated schema inspection; no rental DB found; Planning deliverable only; owner review pending |
| MB-42-008 | Identify completed and incomplete features. | IMPLEMENTED — NOT TESTED | NOT STARTED | PROJECT-STATUS.md; no rental code evidence; Planning deliverable only; owner review pending |
| MB-42-009 | Compare the current product with the research findings. | IMPLEMENTED — NOT TESTED | NOT STARTED | CURRENT-STATE-ASSESSMENT.md; Planning deliverable only; owner review pending |
| MB-42-010 | Create the research-to-requirements traceability matrix. | IMPLEMENTED — NOT TESTED | NOT STARTED | RESEARCH-TO-REQUIREMENTS.md; Planning deliverable only; owner review pending |
| MB-42-011 | Create a complete feature status matrix. | IMPLEMENTED — NOT TESTED | NOT STARTED | PROJECT-STATUS.md; section and listed-item coverage; Planning deliverable only; owner review pending |
| MB-42-012 | Identify technical and legal dependencies. | IMPLEMENTED — NOT TESTED | NOT STARTED | KNOWN-ISSUES.md; Planning deliverable only; owner review pending |
| MB-42-013 | Identify high-risk requirements. | IMPLEMENTED — NOT TESTED | NOT STARTED | KNOWN-ISSUES.md; SECURITY-REQUIREMENTS.md; Planning deliverable only; owner review pending |
| MB-42-014 | Recommend the final development architecture. | PARTIAL | NOT STARTED | ARCHITECTURE.md; recommended, owner selection pending; Planning deliverable only; owner review pending |
| MB-42-015 | Prepare the staged implementation roadmap. | IMPLEMENTED — NOT TESTED | NOT STARTED | IMPLEMENTATION-PLAN.md; Planning deliverable only; owner review pending |
| MB-42-016 | Prepare the first development sprint. | IMPLEMENTED — NOT TESTED | NOT STARTED | IMPLEMENTATION-PLAN.md; conditional sprint 1; Planning deliverable only; owner review pending |
| MB-42-017 | Define measurable acceptance criteria. | IMPLEMENTED — NOT TESTED | NOT STARTED | USER-ACCEPTANCE-TESTS.md; Planning deliverable only; owner review pending |
| MB-42-018 | Define tests for the first sprint. | IMPLEMENTED — NOT TESTED | NOT STARTED | TEST-PLAN.md; USER-ACCEPTANCE-TESTS.md; Planning deliverable only; owner review pending |
| MB-42-019 | Estimate implementation complexity and operating costs. | IMPLEMENTED — NOT TESTED | NOT STARTED | COST-AND-COMPLEXITY.md; unquoted assumptions; Planning deliverable only; owner review pending |
| MB-42-020 | Present the plan for approval. | IMPLEMENTED — NOT TESTED | NOT STARTED | ../validation/APPROVAL-RECORD.md; explicit owner approval 2026-11-09; Owner approved staged direction; validation and development gates remain conditional |
| MB-43 | Full section contract, including all prose constraints; see source lines 1883–1923 | NOT STARTED | NOT STARTED | Planning pack only; no completion evidence; Plan/design only; no rental implementation or software tests |
| MB-43-001 | Verified rental relationships | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-43-002 | Fair and evidence-based reputation | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-43-003 | Secure rental records | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-43-004 | Digital rental management | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-43-005 | AI-assisted administration | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-43-006 | Automated workflows | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-43-007 | Privacy-controlled sharing | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-43-008 | Reliable dispute evidence | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |
| MB-43-009 | Portable rental history | NOT STARTED | NOT STARTED | None; source requirement retained; Not implemented/verified independently |

## Prompt 002 — 11 November 2026
Git repository initialized only in rental-trust-app. Initial commit 82cfaacb7ace56ac9380138adc5c7c35759e2152 pushed to main at https://github.com/StarmanLS/build-rental-trust.git; upstream configured. 46 tests/build/typecheck pass; source unchanged. RT-001 resolved for baseline. Product register unchanged: 839 IDs, TESTED 0, IMPLEMENTED — NOT TESTED 17, PARTIAL 49, NOT STARTED 773, BLOCKED 0 (0.00% tested). Documentation delivery is the follow-up commit containing this report; final remote match will be verified after push. Scope: GitHub only; UI explicitly preserved by owner.

Verified report delivery: remote main matched local 16fc5eb77fe448b195d19379414f6e3b1fcfbd91 after normal push. All 15 numbered Prompt 002 instructions completed through application/report delivery; final verification snapshot adds documentation only. Full product requirement counts unchanged.

## Prompt 003 — 11 November 2026
Shared API mount and 13 real-HTTP boundary tests added; demonstrated charset HTML error response fixed. 59/59 tests, build/typecheck pass. Requirements unchanged: TESTED 0, IMPLEMENTED — NOT TESTED 17, PARTIAL 49, NOT STARTED 773, BLOCKED 0; TOTAL 839; tested coverage 0.00%. RT-007 partially resolved for evidence/handover HTTP coverage; RT-010 resolved for reproduced case. Full source contracts remain incomplete. See docs/reports/0003/DEVELOPMENT-REPORT.md and preserved failure logs.

## Prompt 005 preview recovery — 23 November 2026
The application directory initially contained Prompt 004 report text and generated Next files, but no source tree, Git metadata, dependencies or `.local` database. The approved GitHub `main` branch contained Prompt 003 only (`03d6eed3406783cdb4be24709632428c94b21061`). Source was restored from that commit without replacing surviving reports. Prompt 004 reports are retained in `docs/reports/0004-unpushed/` as historical claims whose source and test evidence are unavailable in this workspace; do not treat their 75-test or Maps/verification claims as current implementation. A new local synthetic database was created because the previous one was absent. The current source is Prompt 003 plus a browser-socket shutdown fix. The local preview and both sample-account dashboards were browser-verified; 59/59 current tests, typecheck and an isolated build passed. No requirement ID changed status in the canonical 839-entry table above: TESTED 0; IMPLEMENTED — NOT TESTED 17; PARTIAL 49; NOT STARTED 773; BLOCKED 0; TOTAL 839; tested coverage 0.00%. Frontend stage remains partial. See the current root reports and `docs/reports/preview-recovery/`.

## Prompt 005 M1.1 — 24 November 2026
Three role-specific dashboard homes and the private invitation-link presentation were added to the recovered Prompt 003 source. Development text was removed from rendered main pages. A provider-neutral AI contract was added without a live model. The owner confirmed the preview in their own browser; all three role homes were browser checked, including mobile and desktop layouts. Final regression: 64/64; typecheck and isolated build passed. This is a verified M1.1 dashboard slice, not acceptance of missing payments, maintenance, reviews, passport, map or verification systems. The canonical register above is unchanged: TESTED 0; IMPLEMENTED — NOT TESTED 17; PARTIAL 49; NOT STARTED 773; BLOCKED 0; TOTAL 839 (0.00% broad-requirement tested). No identifier was added, removed or counted twice. See DEVELOPMENT-REPORT.md and docs/reports/0005-m11 for evidence.

The recipient-bound invitation was also accepted by the sample tenant through the browser. A mutually confirmed relationship persisted after refresh; its future start date is shown separately from an active rental. This does not verify identity, ownership, payment or legal validity.

## Prompt 006 M1.2 — 24 November 2026

Seven focused listing checks and the final 71-test regression passed. A private listing draft now stores structured price, deposit, room, furnishing, availability and description fields; editing stores prior addresses and warns on duplicate addresses. Missing or forged map coordinates cannot publish a listing, and draft records are excluded from marketplace results. Browser save/refresh and mobile/desktop forms were checked. Google Maps access is unavailable, so M1.2 is PARTIAL; no map pin, Street View, walking route, photo pipeline or tenant marketplace UI was claimed. Five existing MB-09 clauses moved NOT STARTED → PARTIAL (001–004, 011); no IDs were added or removed. Current canonical counts: TESTED 0; IMPLEMENTED — NOT TESTED 17; PARTIAL 54; NOT STARTED 768; BLOCKED 0; TOTAL 839; broad tested coverage 0.00%. See the current development report and `docs/MARKETPLACE-ROADMAP.md`.

## Prompt 007 M1.2A — 24 November 2026

Added a configuration-gated Google Maps/Places (New) picker and server-side Place Details confirmation, coordinate/address/duplicate checks, location history and authority-gated publication. No Maps key, billing approval or activation flag exists, so the live map workflow remains untested and M1.2A is PARTIAL. The browser verified only the honest unavailable state at desktop/mobile widths. Final regression: 77/77; typecheck and isolated build passed. No canonical IDs or broad statuses changed: TESTED 0; IMPLEMENTED — NOT TESTED 17; PARTIAL 54; NOT STARTED 768; BLOCKED 0; TOTAL 839; broad tested coverage 0.00%. See DEVELOPMENT-REPORT.md and `docs/MAPS-CONFIGURATION.md`.


## Prompt 009 history

The 839-ID canonical register was preserved with no ID added, removed or reclassified. Counts remain TESTED 0, IMPLEMENTED — NOT TESTED 17, PARTIAL 74, NOT STARTED 748, BLOCKED 0. The local workflow has narrow automated and browser evidence, but the broad clauses include production security or independent checks. Prompt 008 status and evidence are archived at `docs/reports/0008-m12b/`.
