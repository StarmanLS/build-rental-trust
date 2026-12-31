-- Homes a person keeps while looking, and reports about a listing that looks wrong.
CREATE TABLE saved_homes (
 user_id text NOT NULL REFERENCES auth_user(id), property_id uuid NOT NULL REFERENCES properties(id),
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,property_id)
);
CREATE TABLE listing_reports (
 id uuid PRIMARY KEY, property_id uuid NOT NULL REFERENCES properties(id), reporter_id text NOT NULL REFERENCES auth_user(id),
 reason text NOT NULL CHECK(reason IN ('not_theirs','wrong_photos','wrong_details','already_rented','asked_for_money','unfair_words')),
 note text NOT NULL DEFAULT '' CHECK(length(note)<=500),
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','no_problem','held','released')),
 decided_by text REFERENCES auth_user(id), decision_reason text CHECK(length(decision_reason) BETWEEN 10 AND 1000), decided_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((status='open')=(decided_at IS NULL)), CHECK(decided_by IS NULL OR decided_by<>reporter_id)
);
CREATE UNIQUE INDEX one_open_report ON listing_reports(property_id,reporter_id) WHERE status='open';
CREATE INDEX listing_reports_property ON listing_reports(property_id,status);
