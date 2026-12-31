-- Trust gates. A decision keeps the address it was made for.
ALTER TABLE property_verifications ADD COLUMN revision integer NOT NULL DEFAULT 1;
ALTER TABLE property_review_decisions ADD COLUMN address text, ADD COLUMN unit_details text, ADD COLUMN building_details text;
-- The first later address change recorded the address that was in force before it.
UPDATE property_review_decisions d SET address=COALESCE(
 (SELECT h.address FROM property_location_history h WHERE h.property_id=d.property_id AND h.reason='Address changed by claimant' AND h.recorded_at>=d.created_at ORDER BY h.recorded_at LIMIT 1),
 (SELECT p.address FROM properties p WHERE p.id=d.property_id));

ALTER TABLE property_listings ADD COLUMN location_warnings jsonb NOT NULL DEFAULT '[]'::jsonb, ADD COLUMN location_place_address text, ADD COLUMN location_revision integer NOT NULL DEFAULT 0;
ALTER TABLE property_listings DROP CONSTRAINT property_listings_location_status_check;
ALTER TABLE property_listings ADD CONSTRAINT property_listings_location_status_check CHECK(location_status IN ('not_submitted','submitted','under_review','evidence_confirmed','disputed','rejected','correction_requested'));
CREATE TABLE property_location_decisions (
 id uuid PRIMARY KEY, property_id uuid NOT NULL REFERENCES properties(id), reviewer_id text NOT NULL REFERENCES auth_user(id),
 decision text NOT NULL CHECK(decision IN ('confirmed','rejected','correction_requested')),
 reason text NOT NULL CHECK(length(reason) BETWEEN 10 AND 1000),
 address text NOT NULL, latitude numeric(10,7), longitude numeric(10,7), google_place_id text, warnings jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX property_location_decisions_property_idx ON property_location_decisions(property_id,created_at);

-- Approvals that the two reproduced defects let through go back for review. Every decision stays in history.
CREATE TEMP TABLE reopened_claims ON COMMIT DROP AS
 SELECT v.property_id FROM property_verifications v JOIN claims c ON c.property_id=v.property_id AND c.user_id=v.claimant_id
 WHERE c.status='document_reviewed' AND (
  EXISTS(SELECT 1 FROM property_location_history h WHERE h.property_id=v.property_id AND h.reason='Address changed by claimant'
   AND h.recorded_at>(SELECT max(d.created_at) FROM property_review_decisions d WHERE d.property_id=v.property_id AND d.decision IN ('document_reviewed','verified')))
  OR (v.relationship='registered_agent' AND (SELECT count(DISTINCT e.category) FROM property_evidence e WHERE e.property_id=v.property_id AND e.file_state='reviewable_text' AND e.category IN ('agent_registration','owner_authorization'))<2));
UPDATE claims SET status='unverified' WHERE property_id IN (SELECT property_id FROM reopened_claims);
UPDATE property_verifications SET ownership_status='not_started',rental_authority_status='not_started',review_status='not_started',revision=revision+1,updated_at=now() WHERE property_id IN (SELECT property_id FROM reopened_claims);
UPDATE property_listings SET listing_status='paused',updated_at=now() WHERE listing_status='published' AND property_id IN (SELECT property_id FROM reopened_claims);

-- Tenancy lifecycle. Upcoming, active and "term ended" are calculated, never stored.
ALTER TABLE tenancies DROP CONSTRAINT tenancies_status_check;
ALTER TABLE tenancies ADD CONSTRAINT tenancies_status_check CHECK(status IN ('draft','invitation_sent','mutually_confirmed','cancelled','ending','completed'));
ALTER TABLE tenancies ADD COLUMN agreed_end_date date, ADD COLUMN closed_at timestamptz,
 ADD CONSTRAINT tenancies_agreed_end_check CHECK(agreed_end_date IS NULL OR agreed_end_date BETWEEN start_date AND end_date);
CREATE INDEX tenancies_property_idx ON tenancies(property_id,status);
CREATE TABLE tenancy_proposals (
 id uuid PRIMARY KEY, tenancy_id uuid NOT NULL REFERENCES tenancies(id), proposer_id text NOT NULL REFERENCES auth_user(id),
 kind text NOT NULL CHECK(kind IN ('cancel','end_early','complete')),
 end_date date, reason text NOT NULL DEFAULT '' CHECK(length(reason)<=500),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined','withdrawn','lapsed')),
 responder_id text REFERENCES auth_user(id), response_note text NOT NULL DEFAULT '' CHECK(length(response_note)<=500),
 created_at timestamptz NOT NULL DEFAULT now(), responded_at timestamptz,
 CHECK((kind='end_early')=(end_date IS NOT NULL)), CHECK(responder_id IS NULL OR responder_id<>proposer_id)
);
CREATE UNIQUE INDEX one_pending_tenancy_proposal ON tenancy_proposals(tenancy_id) WHERE status='pending';
CREATE INDEX tenancy_proposals_tenancy_idx ON tenancy_proposals(tenancy_id,created_at);
CREATE TABLE tenancy_disputes (
 id uuid PRIMARY KEY, tenancy_id uuid NOT NULL REFERENCES tenancies(id), opened_by text NOT NULL REFERENCES auth_user(id),
 reason text NOT NULL CHECK(length(reason) BETWEEN 10 AND 1000), status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved')),
 resolution_note text NOT NULL DEFAULT '' CHECK(length(resolution_note)<=500), opened_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz
);
CREATE UNIQUE INDEX one_open_dispute_each ON tenancy_disputes(tenancy_id,opened_by) WHERE status='open';
