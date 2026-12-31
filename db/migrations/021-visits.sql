-- Visits to a home before renting it. Dates and times are Malaysia time. Records of past viewings by agents stay in property_viewings.
CREATE TABLE visit_times (
 id uuid PRIMARY KEY, property_id uuid NOT NULL REFERENCES properties(id), on_date date NOT NULL,
 at_time text NOT NULL CHECK(at_time ~ '^(0[89]|1[0-9]):[03]0$'), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(property_id,on_date,at_time)
);
CREATE TABLE visits (
 id uuid PRIMARY KEY, property_id uuid NOT NULL REFERENCES properties(id), host_id text NOT NULL REFERENCES auth_user(id), tenant_id text NOT NULL REFERENCES auth_user(id),
 on_date date NOT NULL, at_time text NOT NULL CHECK(at_time ~ '^(0[89]|1[0-9]):[03]0$'),
 status text NOT NULL DEFAULT 'asked' CHECK(status IN ('asked','confirmed','declined','cancelled')),
 note text NOT NULL DEFAULT '' CHECK(length(note)<=300), meeting text NOT NULL DEFAULT '' CHECK(length(meeting)<=300),
 closed_by text REFERENCES auth_user(id), close_reason text NOT NULL DEFAULT '' CHECK(length(close_reason)<=300),
 host_said text CHECK(host_said IN ('happened','other_absent','i_missed')), tenant_said text CHECK(tenant_said IN ('happened','other_absent','i_missed')),
 matched text CHECK(matched IN ('yes','partly','no')),
 created_at timestamptz NOT NULL DEFAULT now(), answered_at timestamptz, CHECK(host_id<>tenant_id)
);
CREATE UNIQUE INDEX one_live_visit ON visits(property_id,tenant_id) WHERE status IN ('asked','confirmed') AND tenant_said IS NULL AND host_said IS NULL;
CREATE UNIQUE INDEX one_visit_per_time ON visits(property_id,on_date,at_time) WHERE status='confirmed';
CREATE INDEX visits_host ON visits(host_id,on_date);
CREATE INDEX visits_tenant ON visits(tenant_id,on_date);
