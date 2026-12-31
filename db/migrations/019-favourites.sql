-- Things a person saves to use again: items that come with a place, and rules for an agreement.
CREATE TABLE favourites (
 id uuid PRIMARY KEY, user_id text NOT NULL REFERENCES auth_user(id),
 kind text NOT NULL CHECK(kind IN ('item','rule')), used_for text NOT NULL CHECK(used_for IN ('home','business')),
 value text NOT NULL CHECK(length(value) BETWEEN 2 AND 300), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id,kind,used_for,value)
);
