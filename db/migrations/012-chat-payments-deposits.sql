-- Area reviews. The checks on "about" are replaced by wider ones; no saved review changes.
DO $$ DECLARE c record; BEGIN
 FOR c IN SELECT conname FROM pg_constraint WHERE conrelid='reviews'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%about%' LOOP EXECUTE format('ALTER TABLE reviews DROP CONSTRAINT %I',c.conname); END LOOP;
END $$;
ALTER TABLE reviews ADD CONSTRAINT reviews_about_known CHECK(about IN ('landlord','tenant','property','area')),
 ADD CONSTRAINT reviews_about_subject CHECK((about IN ('property','area'))=(subject_id IS NULL)),
 ADD CONSTRAINT reviews_about_side CHECK((author_side='landlord')=(about='tenant')),
 ADD CONSTRAINT reviews_about_relationship CHECK((about='landlord')=(relationship IS NOT NULL));

CREATE TABLE chat_messages (
 id uuid PRIMARY KEY, tenancy_id uuid NOT NULL REFERENCES tenancies(id), author_id text REFERENCES auth_user(id),
 topic text, body text NOT NULL CHECK(length(body) BETWEEN 1 AND 2000), created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX chat_messages_tenancy_idx ON chat_messages(tenancy_id,created_at);

CREATE TABLE rent_accounts (tenancy_id uuid PRIMARY KEY REFERENCES tenancies(id), payee_name text NOT NULL CHECK(length(payee_name) BETWEEN 3 AND 100), last4 text CHECK(last4 ~ '^[0-9]{4}$'), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE payment_slips (
 id uuid PRIMARY KEY, tenancy_id uuid NOT NULL REFERENCES tenancies(id), uploader_id text NOT NULL REFERENCES auth_user(id),
 source text NOT NULL CHECK(source IN ('app','whatsapp')), sha256 text NOT NULL, image_base64 text NOT NULL,
 amount_minor integer CHECK(amount_minor>0), paid_on date, reference text,
 status text NOT NULL CHECK(status IN ('matched','needs_check','received','not_received')), reasons jsonb NOT NULL DEFAULT '[]'::jsonb, read_by text NOT NULL,
 answered_by text REFERENCES auth_user(id), answered_at timestamptz, answer_note text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(tenancy_id,sha256), CHECK(status NOT IN ('matched','received') OR (amount_minor IS NOT NULL AND paid_on IS NOT NULL))
);
CREATE INDEX payment_slips_reference_idx ON payment_slips(reference) WHERE reference IS NOT NULL;
CREATE TABLE whatsapp_links (
 tenancy_id uuid NOT NULL REFERENCES tenancies(id), user_id text NOT NULL REFERENCES auth_user(id), code text NOT NULL UNIQUE, code_expires_at timestamptz NOT NULL,
 phone text UNIQUE, linked_at timestamptz, PRIMARY KEY(tenancy_id,user_id)
);
CREATE TABLE whatsapp_messages (id text PRIMARY KEY, phone text NOT NULL, from_person boolean NOT NULL, body text NOT NULL, slip_id uuid REFERENCES payment_slips(id), created_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE INDEX whatsapp_messages_phone_idx ON whatsapp_messages(phone,created_at);

-- Pretend money only. Real deposits need a licensed bank or trustee; nothing here moves money.
CREATE TABLE deposits (
 id uuid PRIMARY KEY, tenancy_id uuid NOT NULL UNIQUE REFERENCES tenancies(id), plan text NOT NULL CHECK(plan IN ('1+1','2+0.5')),
 total_minor integer NOT NULL CHECK(total_minor>0), agency_name text NOT NULL DEFAULT '', agency_user_id text REFERENCES auth_user(id),
 status text NOT NULL CHECK(status IN ('proposed','declined','agreed','held','released')), held_on date, released_on date, claims_waived_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), CHECK((status IN ('held','released'))=(held_on IS NOT NULL)), CHECK((status='released')=(released_on IS NOT NULL))
);
CREATE TABLE deposit_entries (
 id uuid PRIMARY KEY, deposit_id uuid NOT NULL REFERENCES deposits(id), kind text NOT NULL CHECK(kind IN ('paid_in','to_tenant','to_landlord','interest_tenant','interest_landlord','interest_agency','interest_platform')),
 amount_minor integer NOT NULL CHECK(amount_minor>=0), entry_on date NOT NULL, UNIQUE(deposit_id,kind)
);

CREATE TABLE judge_cases (
 id uuid PRIMARY KEY, tenancy_id uuid NOT NULL REFERENCES tenancies(id), claimant_id text NOT NULL REFERENCES auth_user(id), other_id text NOT NULL REFERENCES auth_user(id), CHECK(claimant_id<>other_id),
 deposit_id uuid REFERENCES deposits(id), topic text NOT NULL CHECK(topic IN ('damage','cleaning','repair','rent','other')), item text NOT NULL CHECK(length(item) BETWEEN 2 AND 100),
 amount_minor integer NOT NULL CHECK(amount_minor>0), statement text NOT NULL CHECK(length(statement) BETWEEN 10 AND 1000), opened_on date NOT NULL,
 answer text CHECK(answer IN ('agree','disagree')), answer_text text NOT NULL DEFAULT '', status text NOT NULL CHECK(status IN ('open','finding','person','closed')),
 finding jsonb, found_on date, claimant_accepted boolean NOT NULL DEFAULT false, other_accepted boolean NOT NULL DEFAULT false,
 final_minor integer CHECK(final_minor BETWEEN 0 AND amount_minor), decided_by text REFERENCES auth_user(id), decision_reason text, closed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((status='closed')=(final_minor IS NOT NULL AND closed_at IS NOT NULL)), CHECK((decided_by IS NULL)=(decision_reason IS NULL))
);
CREATE INDEX judge_cases_tenancy_idx ON judge_cases(tenancy_id,created_at);
CREATE TABLE judge_files (id uuid PRIMARY KEY, case_id uuid NOT NULL REFERENCES judge_cases(id), uploader_id text NOT NULL REFERENCES auth_user(id), sha256 text NOT NULL, image_base64 text NOT NULL, amount_minor integer, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(case_id,sha256));
