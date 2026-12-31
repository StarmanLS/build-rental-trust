-- Repairs: reported by the tenant, planned with the landlord, checked by the tenant. Every step is kept.
CREATE TABLE repairs (
 id uuid PRIMARY KEY, tenancy_id uuid NOT NULL REFERENCES tenancies(id), reporter_id text NOT NULL REFERENCES auth_user(id),
 kind text NOT NULL CHECK(kind IN ('water','electric','aircon','appliance','door','damp','pests','other')), area text NOT NULL CHECK(char_length(area) BETWEEN 2 AND 40), item text NOT NULL CHECK(char_length(item) BETWEEN 2 AND 60),
 urgency text NOT NULL CHECK(urgency IN ('danger','soon','routine')), description text NOT NULL CHECK(char_length(description) BETWEEN 10 AND 1000), reported_on date NOT NULL, answer_by date NOT NULL,
 status text NOT NULL DEFAULT 'reported' CHECK(status IN ('reported','offered','agreed','done','closed','declined','withdrawn')), visit_on date, visit_time text CHECK(visit_time IN ('morning','afternoon','evening')), payer text CHECK(payer IN ('landlord','tenant')), cost_minor integer CHECK(cost_minor BETWEEN 0 AND 100000000),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX repairs_tenancy_idx ON repairs(tenancy_id);
CREATE TABLE repair_steps (
 id uuid PRIMARY KEY, repair_id uuid NOT NULL REFERENCES repairs(id), actor_id text NOT NULL REFERENCES auth_user(id),
 action text NOT NULL CHECK(action IN ('report','offer','agree','change','decline','done','confirm','not_fixed','withdraw')), note text NOT NULL DEFAULT '' CHECK(char_length(note)<=1000), plan jsonb, created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX repair_steps_repair_idx ON repair_steps(repair_id);
CREATE TABLE repair_photos (
 id uuid PRIMARY KEY, repair_id uuid NOT NULL REFERENCES repairs(id), step_id uuid NOT NULL REFERENCES repair_steps(id), uploader_id text NOT NULL REFERENCES auth_user(id),
 sha256 text NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'), image_base64 text NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX repair_photos_repair_idx ON repair_photos(repair_id);
CREATE FUNCTION keep_repair_history() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Repair history cannot change'; END $$;
CREATE TRIGGER keep_repair_steps BEFORE UPDATE OR DELETE ON repair_steps FOR EACH ROW EXECUTE FUNCTION keep_repair_history();
CREATE TRIGGER keep_repair_photos BEFORE UPDATE OR DELETE ON repair_photos FOR EACH ROW EXECUTE FUNCTION keep_repair_history();
