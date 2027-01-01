-- Things to sort out around the first and last day, ticked by the person who does them. The list itself is in server/move-list.ts.
CREATE TABLE move_tasks (
 tenancy_id uuid NOT NULL REFERENCES tenancies(id), task text NOT NULL CHECK(task ~ '^[a-z_]{2,30}$'),
 done_by text NOT NULL REFERENCES auth_user(id), done_on date NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenancy_id,task)
);
