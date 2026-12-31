-- Renewals make a new linked tenancy. A held deposit moves across. Small changes to a signed agreement are signed by both people.
CREATE TABLE renewals (
 id uuid PRIMARY KEY, tenancy_id uuid NOT NULL REFERENCES tenancies(id), proposer_id text NOT NULL REFERENCES auth_user(id), end_date date NOT NULL, rent_minor integer NOT NULL CHECK(rent_minor>0),
 note text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined','withdrawn')), new_tenancy_id uuid UNIQUE REFERENCES tenancies(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), responded_at timestamptz, CHECK((status='accepted')=(new_tenancy_id IS NOT NULL)), CHECK((status='pending')=(responded_at IS NULL))
);
CREATE UNIQUE INDEX renewals_one_pending ON renewals(tenancy_id) WHERE status='pending';
ALTER TABLE deposits ADD COLUMN carried_from uuid UNIQUE REFERENCES deposits(id);
ALTER TABLE deposit_entries DROP CONSTRAINT deposit_entries_kind_check;
ALTER TABLE deposit_entries ADD CONSTRAINT deposit_entries_kind_check CHECK(kind IN ('paid_in','moved_in','to_tenant','to_landlord','moved_on','interest_tenant','interest_landlord','interest_agency','interest_platform'));
CREATE TABLE agreement_changes (
 id uuid PRIMARY KEY, agreement_id uuid NOT NULL REFERENCES agreements(id), number integer NOT NULL CHECK(number>0), proposer_id text NOT NULL REFERENCES auth_user(id),
 items jsonb NOT NULL, body text NOT NULL, sha256 text NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'), effective_on date NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','signed','declined','withdrawn')),
 signed_on date, created_at timestamptz NOT NULL DEFAULT clock_timestamp(), UNIQUE(agreement_id,number), CHECK((status='signed')=(signed_on IS NOT NULL))
);
CREATE UNIQUE INDEX agreement_changes_one_pending ON agreement_changes(agreement_id) WHERE status='pending';
CREATE TABLE agreement_change_signatures (
 change_id uuid NOT NULL REFERENCES agreement_changes(id), user_id text NOT NULL REFERENCES auth_user(id), side text NOT NULL CHECK(side IN ('landlord','tenant')),
 full_name text NOT NULL CHECK(length(full_name) BETWEEN 3 AND 100), sha256 text NOT NULL, signed_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(change_id,side)
);
