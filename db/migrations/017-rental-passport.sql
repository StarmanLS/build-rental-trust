-- Rental Passport: a tenant shows chosen parts of their record to one person, for one reason, until one date.
CREATE TABLE passport_requests (
 id uuid PRIMARY KEY, tenancy_id uuid NOT NULL UNIQUE REFERENCES tenancies(id), landlord_id text NOT NULL REFERENCES auth_user(id),
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','declined','shared')), created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE passport_shares (
 id uuid PRIMARY KEY, tenant_id text NOT NULL REFERENCES auth_user(id), request_id uuid REFERENCES passport_requests(id),
 recipient text NOT NULL CHECK(char_length(recipient) BETWEEN 2 AND 80), purpose text NOT NULL CHECK(char_length(purpose) BETWEEN 5 AND 200),
 sections jsonb NOT NULL CHECK(jsonb_typeof(sections)='array' AND jsonb_array_length(sections)>0),
 token_hash text CHECK(token_hash ~ '^[0-9a-f]{64}$'), created_at timestamptz NOT NULL DEFAULT clock_timestamp(), expires_at timestamptz NOT NULL,
 viewer_id text REFERENCES auth_user(id), accepted_at timestamptz, revoked_at timestamptz,
 CHECK(viewer_id IS NULL OR viewer_id<>tenant_id), CHECK(accepted_at IS NULL OR viewer_id IS NOT NULL), CHECK((request_id IS NULL)=(token_hash IS NOT NULL))
);
CREATE INDEX passport_shares_tenant_idx ON passport_shares(tenant_id);
CREATE INDEX passport_shares_viewer_idx ON passport_shares(viewer_id);
CREATE TABLE passport_views (
 id uuid PRIMARY KEY, share_id uuid NOT NULL REFERENCES passport_shares(id), viewer_id text NOT NULL REFERENCES auth_user(id), viewed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX passport_views_share_idx ON passport_views(share_id);
-- The consent record stays as given. Only the viewer, their acceptance and a stop can be added, once each.
CREATE FUNCTION keep_passport_consent() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'A passport consent record cannot change'; END IF;
 IF NEW.id<>OLD.id OR NEW.tenant_id<>OLD.tenant_id OR NEW.request_id IS DISTINCT FROM OLD.request_id OR NEW.recipient<>OLD.recipient OR NEW.purpose<>OLD.purpose OR NEW.sections<>OLD.sections OR NEW.token_hash IS DISTINCT FROM OLD.token_hash OR NEW.created_at<>OLD.created_at OR NEW.expires_at<>OLD.expires_at
  OR (OLD.viewer_id IS NOT NULL AND NEW.viewer_id IS DISTINCT FROM OLD.viewer_id) OR (OLD.accepted_at IS NOT NULL AND NEW.accepted_at IS DISTINCT FROM OLD.accepted_at) OR (OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS DISTINCT FROM OLD.revoked_at)
 THEN RAISE EXCEPTION 'A passport consent record cannot change'; END IF; RETURN NEW; END $$;
CREATE TRIGGER keep_passport_consent BEFORE UPDATE OR DELETE ON passport_shares FOR EACH ROW EXECUTE FUNCTION keep_passport_consent();
CREATE FUNCTION keep_passport_views() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Passport view history cannot change'; END $$;
CREATE TRIGGER keep_passport_views BEFORE UPDATE OR DELETE ON passport_views FOR EACH ROW EXECUTE FUNCTION keep_passport_views();
