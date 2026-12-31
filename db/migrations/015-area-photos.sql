-- Photos of each area of the home. A record is built as a private draft, shared once, and locked when both people accept it.
CREATE TABLE handover_drafts (
 id uuid PRIMARY KEY, tenancy_id uuid NOT NULL REFERENCES tenancies(id), author_id text NOT NULL REFERENCES auth_user(id), phase text NOT NULL CHECK(phase IN ('move_in','move_out')),
 items jsonb NOT NULL CHECK(jsonb_typeof(items)='array'), created_at timestamptz NOT NULL DEFAULT clock_timestamp(), updated_at timestamptz NOT NULL DEFAULT clock_timestamp(), UNIQUE(tenancy_id,author_id,phase)
);
CREATE TABLE handover_photos (
 id uuid PRIMARY KEY, tenancy_id uuid NOT NULL REFERENCES tenancies(id), uploader_id text NOT NULL REFERENCES auth_user(id), draft_id uuid REFERENCES handover_drafts(id) ON DELETE SET NULL, handover_id uuid REFERENCES handovers(id),
 sha256 text NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'), image_base64 text NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX handover_photos_tenancy_idx ON handover_photos(tenancy_id);
CREATE INDEX handover_photos_draft_idx ON handover_photos(draft_id);
ALTER TABLE handover_responses ADD COLUMN photo_id uuid REFERENCES handover_photos(id);
CREATE TABLE handover_locks (
 handover_id uuid PRIMARY KEY REFERENCES handovers(id), sha256 text NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'), locked_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
-- The database itself refuses to change a locked record or a shared photo, whatever the app asks for.
CREATE FUNCTION keep_locked_handover() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF EXISTS(SELECT 1 FROM handover_locks WHERE handover_id=OLD.id) THEN RAISE EXCEPTION 'A locked handover record cannot change'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW; END $$;
CREATE TRIGGER keep_locked_handover BEFORE UPDATE OR DELETE ON handovers FOR EACH ROW EXECUTE FUNCTION keep_locked_handover();
CREATE FUNCTION keep_locked_responses() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF EXISTS(SELECT 1 FROM handover_locks WHERE handover_id=CASE WHEN TG_OP='INSERT' THEN NEW.handover_id ELSE OLD.handover_id END) THEN RAISE EXCEPTION 'A locked handover record cannot change'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW; END $$;
CREATE TRIGGER keep_locked_responses BEFORE INSERT OR UPDATE OR DELETE ON handover_responses FOR EACH ROW EXECUTE FUNCTION keep_locked_responses();
CREATE FUNCTION keep_handover_lock() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'A handover lock cannot change'; END $$;
CREATE TRIGGER keep_handover_lock BEFORE UPDATE OR DELETE ON handover_locks FOR EACH ROW EXECUTE FUNCTION keep_handover_lock();
CREATE FUNCTION keep_shared_photo() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF TG_OP='DELETE' THEN IF OLD.handover_id IS NOT NULL THEN RAISE EXCEPTION 'A shared photo cannot be removed'; END IF; RETURN OLD; END IF;
 IF NEW.sha256<>OLD.sha256 OR NEW.image_base64<>OLD.image_base64 OR NEW.uploader_id<>OLD.uploader_id OR NEW.created_at<>OLD.created_at OR (OLD.handover_id IS NOT NULL AND NEW.handover_id IS DISTINCT FROM OLD.handover_id) THEN RAISE EXCEPTION 'A saved photo cannot change'; END IF;
 RETURN NEW; END $$;
CREATE TRIGGER keep_shared_photo BEFORE UPDATE OR DELETE ON handover_photos FOR EACH ROW EXECUTE FUNCTION keep_shared_photo();
