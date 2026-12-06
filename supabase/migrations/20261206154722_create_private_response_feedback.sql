-- Store explicit negative-answer feedback for quality review and aggregate prompt adaptation.
-- The Worker uses the Supabase service_role key; browser roles receive no table access.

create table if not exists public.response_feedback (
  id uuid primary key default gen_random_uuid(),
  feedback_id uuid not null unique,
  created_at timestamptz not null default now(),
  reason text not null check (reason in ('incorrect','sources','irrelevant','incomplete','formatting','other')),
  details text null check (details is null or char_length(details) <= 800),
  question text not null check (char_length(question) between 1 and 2000),
  answer_excerpt text not null check (char_length(answer_excerpt) between 1 and 2500),
  model text not null default 'gemini-3.1-flash-lite'
);

create index if not exists response_feedback_created_at_idx
  on public.response_feedback (created_at desc);

create index if not exists response_feedback_reason_created_idx
  on public.response_feedback (reason, created_at desc);

alter table public.response_feedback enable row level security;

revoke all on table public.response_feedback from public, anon, authenticated;
grant usage on schema public to service_role;
grant select, insert on table public.response_feedback to service_role;

comment on table public.response_feedback is
  'Negative answer feedback submitted explicitly by users. Used for aggregate prompt guidance; contains no user account or IP identifier.';
