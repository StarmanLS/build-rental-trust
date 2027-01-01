-- A letter of offer for business premises, accepted together with the invitation. The words never change after they are saved.
CREATE TABLE offer_letters (
 id uuid PRIMARY KEY, tenancy_id uuid NOT NULL REFERENCES tenancies(id), author_id text NOT NULL REFERENCES auth_user(id), terms_version integer NOT NULL,
 terms jsonb NOT NULL, body text NOT NULL, sha256 text NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'), author_name text NOT NULL CHECK(char_length(author_name) BETWEEN 3 AND 100),
 status text NOT NULL DEFAULT 'offered' CHECK(status IN ('offered','accepted','replaced')),
 accepted_by text REFERENCES auth_user(id), accepted_name text CHECK(char_length(accepted_name) BETWEEN 3 AND 100), accepted_at timestamptz, sign_by date, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((status='accepted')=(accepted_by IS NOT NULL AND accepted_name IS NOT NULL AND accepted_at IS NOT NULL AND sign_by IS NOT NULL))
);
CREATE UNIQUE INDEX offer_letters_live ON offer_letters(tenancy_id) WHERE status IN ('offered','accepted');
-- Money the tenant pays straight to the landlord: the earnest deposit and the renovation deposit. Rental Trust records what each person says and holds nothing.
CREATE TABLE direct_deposits (
 tenancy_id uuid NOT NULL REFERENCES tenancies(id), kind text NOT NULL CHECK(kind IN ('earnest','renovation')), amount_minor integer NOT NULL CHECK(amount_minor BETWEEN 1 AND 100000000),
 status text NOT NULL DEFAULT 'due' CHECK(status IN ('due','sent','received','returned','closed')),
 sent_on date, received_on date, returned_on date, closed_on date, kept_minor integer NOT NULL DEFAULT 0 CHECK(kept_minor BETWEEN 0 AND amount_minor), reason text NOT NULL DEFAULT '' CHECK(char_length(reason)<=500),
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(tenancy_id,kind)
);
