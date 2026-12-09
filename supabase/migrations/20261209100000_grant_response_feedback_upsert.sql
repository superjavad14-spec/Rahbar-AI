-- PostgREST upsert uses INSERT ... ON CONFLICT DO UPDATE.
-- The feedback endpoint uses resolution=merge-duplicates, so service_role
-- needs UPDATE privilege in addition to the existing SELECT and INSERT grants.
-- Keep this privilege limited to the server-side service_role.
grant update on table public.response_feedback to service_role;
