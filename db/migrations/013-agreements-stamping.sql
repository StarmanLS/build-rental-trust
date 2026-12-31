-- Tenancy agreements written in the app, signed by both people, and their stamping. IC and tax numbers are never stored.
CREATE TABLE agreements (
 id uuid PRIMARY KEY, tenancy_id uuid NOT NULL REFERENCES tenancies(id), version integer NOT NULL CHECK(version>0), author_id text NOT NULL REFERENCES auth_user(id),
 options jsonb NOT NULL, body text NOT NULL, sha256 text NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'), status text NOT NULL CHECK(status IN ('offered','signed','replaced')),
 change_note text, signed_on date, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(tenancy_id,version), CHECK((status='signed')=(signed_on IS NOT NULL))
);
CREATE UNIQUE INDEX agreements_one_current ON agreements(tenancy_id) WHERE status IN ('offered','signed');
CREATE TABLE agreement_signatures (
 agreement_id uuid NOT NULL REFERENCES agreements(id), user_id text NOT NULL REFERENCES auth_user(id), side text NOT NULL CHECK(side IN ('landlord','tenant')),
 full_name text NOT NULL CHECK(length(full_name) BETWEEN 3 AND 100), sha256 text NOT NULL, signed_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(agreement_id,side)
);
CREATE TABLE stampings (
 id uuid PRIMARY KEY, agreement_id uuid NOT NULL UNIQUE REFERENCES agreements(id), route text NOT NULL CHECK(route IN ('self','agent')), requested_by text NOT NULL REFERENCES auth_user(id),
 status text NOT NULL CHECK(status IN ('sending','awaiting_payment','processing','needs_action','stamped','cancelled')), copies integer NOT NULL DEFAULT 0 CHECK(copies BETWEEN 0 AND 10),
 charges jsonb, payment_url text, certificate_url text, reference text, stamped_on date, image_base64 text, details_match boolean, notes jsonb NOT NULL DEFAULT '[]'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
