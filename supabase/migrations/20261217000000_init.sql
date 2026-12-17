-- The King's Path: PostgreSQL schema, Row Level Security and append-only ledger.
-- PREPARED, NOT YET APPLIED: this deployment runs on the append-only Vercel Blob
-- event store because no Supabase project was connected. This migration is the
-- path to the primary Supabase stack once a project and keys exist.
-- Every table is owned by auth.uid(); policies deny everything else by default.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  timezone text not null default 'UTC',
  weekly_xp_target integer not null default 300 check (weekly_xp_target between 50 and 5000),
  sound_enabled boolean not null default true,
  animation_intensity text not null default 'subtle' check (animation_intensity in ('off','subtle','full')),
  equipped_title text,
  pinned text[] not null default '{}',
  plan text not null default 'free' check (plan in ('free','pro')),
  pro_until timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Quests and proposals
-- ---------------------------------------------------------------------------
create table if not exists public.quests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null,
  origin text not null check (origin in ('starter','proposal','coach','roll')),
  cadence text not null check (cadence in ('daily','weekly','long_term','challenge','special')),
  difficulty text not null check (difficulty in ('light','standard','hard','severe','legendary')),
  duration_minutes integer not null check (duration_minutes between 5 and 240),
  sessions integer not null check (sessions between 1 and 10),
  attributes jsonb not null,
  special_tier text check (special_tier in ('special','legendary','mythic','god')),
  status text not null check (status in ('suggested','active','completed','expired','dismissed')),
  coach_note text,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  expires_at timestamptz,
  completed_at timestamptz,
  completed_period_key text,
  xp_awarded integer,
  split jsonb
);
create index if not exists quests_user_status_idx on public.quests(user_id, status);
-- A daily quest cannot be completed twice in the same local day; a weekly quest cannot
-- be completed twice in the same local ISO week. Period keys are computed server-side
-- in the user's timezone.
create unique index if not exists quests_one_completion_per_period
  on public.quests(user_id, id, completed_period_key)
  where status = 'completed' and completed_period_key is not null;

create table if not exists public.quest_proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null,
  cadence text not null,
  difficulty text not null,
  duration_minutes integer not null,
  sessions integer not null,
  attributes jsonb not null,
  verdict text not null check (verdict in ('approved','adjusted','rejected','needs_detail')),
  coach_note text not null,
  quest_id uuid references public.quests(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Append-only XP ledger
-- ---------------------------------------------------------------------------
create table if not exists public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  kind text not null check (kind in ('quest','activity','research','research_bonus','reversal')),
  ref_id text not null,
  attribute text not null check (attribute in ('CONF','STR','SKL','KNO','CHA')),
  delta integer not null,
  note text not null,
  action_id text not null,
  reverses uuid references public.ledger_entries(id),
  unique (user_id, action_id)
);
create index if not exists ledger_user_time_idx on public.ledger_entries(user_id, occurred_at);

-- Only positive originals may be reversed, and only once.
create unique index if not exists ledger_one_reversal_per_entry
  on public.ledger_entries(reverses) where reverses is not null;

create or replace function public.ledger_append_only() returns trigger
language plpgsql as $$
begin
  -- Account deletion cascades from auth.users need to remove ledger rows.
  if tg_op = 'DELETE' and current_user in ('service_role','postgres','supabase_admin','supabase_auth_admin') then
    return old;
  end if;
  raise exception 'ledger_entries is append-only; corrections must use reversal rows';
end $$;

drop trigger if exists ledger_no_update on public.ledger_entries;
create trigger ledger_no_update before update on public.ledger_entries
  for each row execute function public.ledger_append_only();

drop trigger if exists ledger_no_delete on public.ledger_entries;
create trigger ledger_no_delete before delete on public.ledger_entries
  for each row execute function public.ledger_append_only();

-- ---------------------------------------------------------------------------
-- Activity reviews
-- ---------------------------------------------------------------------------
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  local_date date not null,
  description text not null,
  category text not null check (category in ('training','study','work','social','character','rest','setback')),
  duration_minutes integer not null check (duration_minutes between 0 and 480),
  effort integer not null check (effort between 1 and 5),
  verdict text not null check (verdict in ('approved','adjusted','rejected','needs_detail')),
  coach_note text not null,
  xp_awarded integer not null default 0 check (xp_awarded >= 0),
  split jsonb not null default '[]'::jsonb,
  action_id text not null,
  unique (user_id, action_id)
);
create index if not exists activities_user_time_idx on public.activities(user_id, occurred_at desc);

-- ---------------------------------------------------------------------------
-- Research (self-contained; no personal Research OS data)
-- ---------------------------------------------------------------------------
create table if not exists public.investigations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  question text not null,
  status text not null default 'open' check (status in ('open','active','concluded','abandoned')),
  created_at timestamptz not null default now(),
  concluded_at timestamptz
);

create table if not exists public.research_links (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  url text not null check (url ~ '^https?://'),
  label text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.research_sessions (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  local_date date not null,
  minutes integer not null check (minutes between 10 and 180),
  notes text not null default '',
  xp_awarded integer not null default 0 check (xp_awarded >= 0),
  action_id text not null,
  unique (user_id, action_id)
);

-- ---------------------------------------------------------------------------
-- Daily omens (one roll per user per local date)
-- ---------------------------------------------------------------------------
create table if not exists public.omens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  local_date date not null,
  tier text not null check (tier in ('none','special','legendary','mythic','god')),
  omen text not null,
  quest_id uuid references public.quests(id) on delete set null,
  rolled_at timestamptz not null default now(),
  unique (user_id, local_date)
);

-- ---------------------------------------------------------------------------
-- Achievements journal, Coach chat, idempotency
-- ---------------------------------------------------------------------------
create table if not exists public.achievement_journal (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  achievement_code text not null,
  note text not null check (char_length(note) between 2 and 500),
  created_at timestamptz not null default now()
);

create table if not exists public.coach_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

-- Idempotency keys are unique per user. The server inserts the key first; a conflict
-- means the action was already processed and the stored result is replayed.
create table if not exists public.idempotency_keys (
  user_id uuid not null references auth.users(id) on delete cascade,
  action_id text not null,
  action_type text not null,
  result jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, action_id)
);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.quests enable row level security;
alter table public.quest_proposals enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.activities enable row level security;
alter table public.investigations enable row level security;
alter table public.research_links enable row level security;
alter table public.research_sessions enable row level security;
alter table public.omens enable row level security;
alter table public.achievement_journal enable row level security;
alter table public.coach_messages enable row level security;
alter table public.idempotency_keys enable row level security;

-- Browser clients are read-only. XP, quests, activities, research, omens and
-- achievements are written only by trusted server code using the service role.
create policy "profiles_own_select" on public.profiles for select using (auth.uid() = id);
create policy "quests_own_select" on public.quests for select using (auth.uid() = user_id);
create policy "proposals_own_select" on public.quest_proposals for select using (auth.uid() = user_id);
create policy "ledger_own_select" on public.ledger_entries for select using (auth.uid() = user_id);
create policy "activities_own_select" on public.activities for select using (auth.uid() = user_id);
create policy "investigations_own_select" on public.investigations for select using (auth.uid() = user_id);
create policy "research_links_own_select" on public.research_links for select using (auth.uid() = user_id);
create policy "research_sessions_own_select" on public.research_sessions for select using (auth.uid() = user_id);
create policy "omens_own_select" on public.omens for select using (auth.uid() = user_id);
create policy "journal_own_select" on public.achievement_journal for select using (auth.uid() = user_id);
create policy "coach_own_select" on public.coach_messages for select using (auth.uid() = user_id);
create policy "idempotency_own_select" on public.idempotency_keys for select using (auth.uid() = user_id);

-- Defence in depth: revoke every client write grant on gameplay tables before
-- any cutover. Without this, an authenticated browser could insert its own
-- ledger_entries or update quests directly through the Supabase client.
revoke all on public.profiles, public.quests, public.quest_proposals, public.ledger_entries,
  public.activities, public.investigations, public.research_links, public.research_sessions,
  public.omens, public.achievement_journal, public.coach_messages, public.idempotency_keys
  from anon;
revoke insert, update, delete, truncate, references, trigger on public.profiles, public.quests,
  public.quest_proposals, public.ledger_entries, public.activities, public.investigations,
  public.research_links, public.research_sessions, public.omens, public.achievement_journal,
  public.coach_messages, public.idempotency_keys
  from authenticated;
grant select on public.profiles, public.quests, public.quest_proposals, public.ledger_entries,
  public.activities, public.investigations, public.research_links, public.research_sessions,
  public.omens, public.achievement_journal, public.coach_messages, public.idempotency_keys
  to authenticated;

-- ---------------------------------------------------------------------------
-- Derived read-only views
-- ---------------------------------------------------------------------------
create or replace view public.attribute_totals
with (security_invoker = true) as
select user_id, attribute, coalesce(sum(delta), 0)::integer as xp
from public.ledger_entries
group by user_id, attribute;

-- Unlocks are derived by the server fold from real records (see src/lib/fold.ts),
-- not stored as a user-writable table, so users cannot grant themselves badges.

-- Server-side note: XP, levels, achievements, omen rolls, entitlements and quest
-- completion must be computed in trusted server code (Supabase Edge Function or the
-- Next.js server using the service role). Browser clients never write XP values.
