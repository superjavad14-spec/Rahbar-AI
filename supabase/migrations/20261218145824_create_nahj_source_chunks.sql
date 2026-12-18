-- Dedicated, private source store for the Nahj al-Balagha assistant.
-- Supporting commentary is searchable but is never exposed as a user-facing citation.
create extension if not exists pgroonga with schema extensions;

create table if not exists public.nahj_source_chunks (
  id text primary key,
  reference text,
  kind text not null,
  source_role text not null check (source_role in ('primary','support')),
  source_label text not null,
  section_title text,
  content text not null,
  pages jsonb not null default '[]'::jsonb,
  reference_id text,
  text_hash text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists nahj_source_chunks_content_pgroonga_idx on public.nahj_source_chunks using pgroonga (content);
create index if not exists nahj_source_chunks_label_pgroonga_idx on public.nahj_source_chunks using pgroonga (source_label);
create index if not exists nahj_source_chunks_reference_pgroonga_idx on public.nahj_source_chunks using pgroonga (reference);
create index if not exists nahj_source_chunks_section_pgroonga_idx on public.nahj_source_chunks using pgroonga (section_title);
create index if not exists nahj_source_chunks_role_kind_idx on public.nahj_source_chunks (source_role, kind);

alter table public.nahj_source_chunks enable row level security;
revoke all on table public.nahj_source_chunks from anon, authenticated;
grant select, insert, update, delete on table public.nahj_source_chunks to service_role;

drop function if exists public.search_nahj_source_chunks(text, integer);
create function public.search_nahj_source_chunks(search_text text, result_limit integer default 60)
returns table (id text, reference text, canonical_reference text, kind text, source_role text, source_label text, section_title text, content text, pages jsonb, reference_id text, text_hash text, metadata jsonb, relevance real)
language sql stable security invoker
set search_path = public, extensions
as $$
  with matched as (
    select c.*,
      case when c.source_role = 'primary' then c.reference
           when p.id is not null then p.reference else null end as canonical_ref,
      greatest(
        case when c.content &@~ search_text then 1.0 else 0.0 end,
        case when c.source_label &@~ search_text then 0.8 else 0.0 end,
        case when c.reference is not null and c.reference &@~ search_text then 0.9 else 0.0 end,
        case when c.section_title is not null and c.section_title &@~ search_text then 0.7 else 0.0 end
      )::real as score
    from public.nahj_source_chunks c
    left join public.nahj_source_chunks p on p.id = c.reference_id and p.source_role = 'primary'
    where length(trim(coalesce(search_text,''))) > 0
      and (c.content &@~ search_text or c.source_label &@~ search_text
        or (c.reference is not null and c.reference &@~ search_text)
        or (c.section_title is not null and c.section_title &@~ search_text))
  ),
  ranked as (
    select m.*,
      row_number() over (partition by m.source_role order by m.score desc, m.id) as role_rank
    from matched m
  ),
  limits as (
    select greatest(1, least(coalesce(result_limit,60),100)) as total_limit,
      greatest(1, least(coalesce(result_limit,60) / 2, 50)) as primary_limit,
      greatest(1, least(coalesce(result_limit,60) - (coalesce(result_limit,60) / 2), 80)) as support_limit
  )
  select r.id, r.reference, r.canonical_ref, r.kind, r.source_role, r.source_label,
    r.section_title, r.content, r.pages, r.reference_id, r.text_hash, r.metadata, r.score
  from ranked r cross join limits l
  where (r.source_role = 'primary' and r.role_rank <= l.primary_limit)
     or (r.source_role = 'support' and r.role_rank <= l.support_limit)
  order by r.score desc, case when r.source_role = 'primary' then 0 else 1 end, r.id
  limit (select total_limit from limits);
$$;

revoke all on function public.search_nahj_source_chunks(text, integer) from public, anon, authenticated;
grant execute on function public.search_nahj_source_chunks(text, integer) to service_role;
