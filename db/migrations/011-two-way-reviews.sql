-- Two-way reviews of one completed tenancy. Nothing is shown to the other person until publication.
ALTER TABLE tenancies ADD COLUMN reviews_published_at timestamptz;
CREATE TABLE reviews (
 id uuid PRIMARY KEY, tenancy_id uuid NOT NULL REFERENCES tenancies(id), property_id uuid NOT NULL REFERENCES properties(id),
 author_id text NOT NULL REFERENCES auth_user(id), author_side text NOT NULL CHECK(author_side IN ('tenant','landlord')),
 about text NOT NULL CHECK(about IN ('landlord','tenant','property')), subject_id text REFERENCES auth_user(id),
 relationship text CHECK(relationship IN ('owner','agent','manager')),
 answers jsonb NOT NULL, rent_again text CHECK(rent_again IN ('yes','no','no_answer')),
 comment text NOT NULL DEFAULT '' CHECK(length(comment)<=1000), shown_comment text NOT NULL DEFAULT '',
 linked_record text CHECK(linked_record IN ('handover','agreement','dispute')),
 status text NOT NULL CHECK(status IN ('held','cleared','refused','published','hidden','removed')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), published_at timestamptz,
 UNIQUE(tenancy_id,author_id,about),
 CHECK((about='property')=(subject_id IS NULL)), CHECK(subject_id IS NULL OR subject_id<>author_id),
 CHECK((author_side='landlord')=(about='tenant')), CHECK((about='landlord')=(relationship IS NOT NULL)),
 CHECK((status IN ('published','hidden','removed'))=(published_at IS NOT NULL))
);
CREATE INDEX reviews_subject_idx ON reviews(subject_id,about,status);
CREATE INDEX reviews_property_idx ON reviews(property_id,about,status);
CREATE TABLE review_replies (
 id uuid PRIMARY KEY, review_id uuid NOT NULL UNIQUE REFERENCES reviews(id), author_id text NOT NULL REFERENCES auth_user(id),
 body text NOT NULL CHECK(length(body) BETWEEN 1 AND 1000), shown_body text NOT NULL,
 status text NOT NULL CHECK(status IN ('held','published','refused')), created_at timestamptz NOT NULL DEFAULT now(), published_at timestamptz
);
-- Every check, report and appeal, with its decision. Rows are never rewritten after a decision.
CREATE TABLE review_cases (
 id uuid PRIMARY KEY, review_id uuid NOT NULL REFERENCES reviews(id), target text NOT NULL CHECK(target IN ('review','reply')),
 kind text NOT NULL CHECK(kind IN ('check','report','appeal')), appeal_of uuid UNIQUE REFERENCES review_cases(id),
 opened_by text REFERENCES auth_user(id), concerns jsonb NOT NULL DEFAULT '[]'::jsonb, detail text NOT NULL DEFAULT '' CHECK(length(detail)<=1000),
 content text NOT NULL, status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','decided','superseded')),
 outcome text CHECK(outcome IN ('allow','redact','refuse')), redactions jsonb NOT NULL DEFAULT '[]'::jsonb,
 reason text CHECK(reason IS NULL OR length(reason) BETWEEN 10 AND 1000), decided_by text REFERENCES auth_user(id), decided_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((kind='appeal')=(appeal_of IS NOT NULL)), CHECK((status='decided')=(outcome IS NOT NULL AND reason IS NOT NULL AND decided_by IS NOT NULL AND decided_at IS NOT NULL))
);
CREATE INDEX review_cases_review_idx ON review_cases(review_id,created_at);
CREATE UNIQUE INDEX one_report_each ON review_cases(review_id,target,opened_by) WHERE kind='report';
