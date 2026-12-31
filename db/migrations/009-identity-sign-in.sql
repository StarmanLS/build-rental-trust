-- Sign-in identities are matched by issuer plus subject. account_id holds "issuer|subject".
CREATE UNIQUE INDEX auth_account_provider_subject_idx ON auth_account(provider_id,account_id);
-- A contact email becomes auth_user.email only after its owner opens the emailed link while signed in.
CREATE TABLE contact_email_confirmations (
 id uuid PRIMARY KEY,
 user_id text NOT NULL REFERENCES auth_user(id),
 email text NOT NULL,
 token_hash text NOT NULL CHECK(length(token_hash)=64),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','replaced')),
 expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_pending_contact_email ON contact_email_confirmations(user_id) WHERE status='pending';
-- Fictional people offered by the local test sign-in only. Never used by the real provider.
CREATE TABLE test_identity_people (
 subject text PRIMARY KEY,
 name text NOT NULL,
 note text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now()
);
-- Remembers which issuer opened the current sessions, so changing provider signs everyone out.
CREATE TABLE identity_issuer (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 issuer text NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
