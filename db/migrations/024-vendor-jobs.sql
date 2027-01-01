-- Landlords post work, vendors send private offers, the landlord accepts one and pays that vendor directly.
ALTER TABLE user_roles DROP CONSTRAINT user_roles_role_check;
ALTER TABLE user_roles ADD CONSTRAINT user_roles_role_check CHECK(role IN ('tenant','landlord','agent','vendor'));
DO $$ DECLARE c text; BEGIN FOR c IN SELECT conname FROM pg_constraint WHERE conrelid='user_preferences'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%active_role%' LOOP EXECUTE format('ALTER TABLE user_preferences DROP CONSTRAINT %I',c); END LOOP; END $$;
ALTER TABLE user_preferences ADD CONSTRAINT user_preferences_active_role_check CHECK(active_role IN ('tenant','landlord','agent','vendor'));
-- What a vendor says about their own business. Nothing here has been checked.
CREATE TABLE vendors (
 user_id text PRIMARY KEY REFERENCES auth_user(id), business text NOT NULL CHECK(char_length(business) BETWEEN 2 AND 80), kinds jsonb NOT NULL, about text NOT NULL DEFAULT '' CHECK(char_length(about)<=300),
 company_no text NOT NULL DEFAULT '' CHECK(char_length(company_no)<=30), licence_no text NOT NULL DEFAULT '' CHECK(char_length(licence_no)<=40), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE jobs (
 id uuid PRIMARY KEY, owner_id text NOT NULL REFERENCES auth_user(id), property_id uuid NOT NULL REFERENCES properties(id), repair_id uuid REFERENCES repairs(id),
 kind text NOT NULL CHECK(kind ~ '^[a-z]{2,20}$'), title text NOT NULL CHECK(char_length(title) BETWEEN 4 AND 80), description text NOT NULL CHECK(char_length(description) BETWEEN 10 AND 1000), wanted_by date NOT NULL,
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','given','done','approved','paid','closed','cancelled')), offer_id uuid, again boolean, paid_on date, created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX jobs_owner_idx ON jobs(owner_id);
CREATE INDEX jobs_open_idx ON jobs(kind) WHERE status='open';
CREATE TABLE job_offers (
 id uuid PRIMARY KEY, job_id uuid NOT NULL REFERENCES jobs(id), vendor_id text NOT NULL REFERENCES vendors(user_id), price_minor integer NOT NULL CHECK(price_minor BETWEEN 100 AND 100000000), start_on date NOT NULL, note text NOT NULL DEFAULT '' CHECK(char_length(note)<=500),
 status text NOT NULL DEFAULT 'sent' CHECK(status IN ('sent','accepted','not_chosen','withdrawn')), created_at timestamptz NOT NULL DEFAULT clock_timestamp(), UNIQUE(job_id,vendor_id)
);
CREATE INDEX job_offers_vendor_idx ON job_offers(vendor_id);
ALTER TABLE jobs ADD CONSTRAINT jobs_offer_fk FOREIGN KEY(offer_id) REFERENCES job_offers(id);
CREATE TABLE job_steps (
 id uuid PRIMARY KEY, job_id uuid NOT NULL REFERENCES jobs(id), actor_id text NOT NULL REFERENCES auth_user(id), action text NOT NULL CHECK(action ~ '^[a-z_]{2,20}$'), note text NOT NULL DEFAULT '' CHECK(char_length(note)<=500), created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX job_steps_job_idx ON job_steps(job_id);
CREATE TABLE job_photos (
 id uuid PRIMARY KEY, job_id uuid NOT NULL REFERENCES jobs(id), uploader_id text NOT NULL REFERENCES auth_user(id), phase text NOT NULL CHECK(phase IN ('before','after')),
 sha256 text NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'), image_base64 text NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX job_photos_job_idx ON job_photos(job_id);
CREATE FUNCTION keep_job_history() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Job history cannot change'; END $$;
CREATE TRIGGER keep_job_steps BEFORE UPDATE OR DELETE ON job_steps FOR EACH ROW EXECUTE FUNCTION keep_job_history();
CREATE TRIGGER keep_job_photos BEFORE UPDATE OR DELETE ON job_photos FOR EACH ROW EXECUTE FUNCTION keep_job_history();
