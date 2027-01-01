-- Registrations a vendor states, a landlord's own look-up of them, and jobs that come round again.
CREATE TABLE vendor_papers (
 vendor_id text NOT NULL REFERENCES vendors(user_id), kind text NOT NULL CHECK(kind IN ('cidb','st','insurance')), number text NOT NULL CHECK(char_length(number) BETWEEN 3 AND 40), expires_on date, updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(vendor_id,kind)
);
-- Private to the landlord who looked. It belongs to the number, so a changed number needs a new look.
CREATE TABLE vendor_lookups (
 landlord_id text NOT NULL REFERENCES auth_user(id), vendor_id text NOT NULL REFERENCES vendors(user_id), kind text NOT NULL CHECK(kind IN ('ssm','cidb','st')), number text NOT NULL, found boolean NOT NULL, looked_on date NOT NULL, PRIMARY KEY(landlord_id,vendor_id,kind)
);
ALTER TABLE jobs ADD COLUMN repeat_months integer NOT NULL DEFAULT 0 CHECK(repeat_months IN (0,1,3,4,6,12));
ALTER TABLE jobs ADD COLUMN approved_on date;
ALTER TABLE jobs ADD COLUMN again_of uuid REFERENCES jobs(id);
ALTER TABLE jobs ADD COLUMN only_vendor text REFERENCES vendors(user_id);
CREATE INDEX jobs_again_idx ON jobs(again_of);
UPDATE jobs j SET approved_on=(s.at AT TIME ZONE 'Asia/Kuala_Lumpur')::date FROM (SELECT job_id,max(created_at) at FROM job_steps WHERE action='approve' GROUP BY job_id) s WHERE s.job_id=j.id;
