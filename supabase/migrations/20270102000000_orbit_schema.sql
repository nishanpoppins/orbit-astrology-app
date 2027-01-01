-- Orbit schema — run with `supabase db push` or paste into the SQL editor.
-- Every table is per-user with row-level security. No service-role key in clients.

create extension if not exists "pgcrypto";

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  email text,
  interests text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.birth_details (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  birth_date date not null,
  birth_time time,                       -- null = unknown, never guessed
  place_label text not null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  time_zone text not null,
  created_at timestamptz not null default now(),
  unique (user_id)
);

create table public.birth_charts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  system text not null default 'tropical' check (system in ('tropical', 'sidereal')),
  house_system text not null default 'whole' check (house_system in ('whole', 'equal', 'porphyry')),
  ascendant double precision,
  midheaven double precision,
  calculated_at timestamptz not null default now()
);

create table public.planetary_positions (
  id uuid primary key default gen_random_uuid(),
  chart_id uuid not null references public.birth_charts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  planet text not null,
  longitude double precision not null check (longitude >= 0 and longitude < 360),
  house int check (house between 1 and 12),
  retrograde boolean not null default false,
  unique (chart_id, planet)
);

create table public.daily_readings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  reading_date date not null,
  headline text not null,
  body jsonb not null,
  source text not null default 'on-device',
  created_at timestamptz not null default now(),
  unique (user_id, reading_date)          -- cache: one reading per user per day
);

create table public.saved_readings (
  user_id uuid not null references auth.users (id) on delete cascade,
  reading_date date not null,
  primary key (user_id, reading_date)
);

create table public.relationship_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  relationship text not null check (relationship in ('Partner', 'Friend', 'Family', 'Colleague')),
  birth_date date not null,
  birth_time time,
  place_label text not null,
  latitude double precision not null,
  longitude double precision not null,
  time_zone text not null,
  created_at timestamptz not null default now()
);

create table public.compatibility_readings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  relationship_id uuid not null references public.relationship_profiles (id) on delete cascade,
  sections jsonb not null,
  calculated_at timestamptz not null default now()
);

create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default '',
  body text not null default '',
  entry_date date not null,
  mood text,
  tags text[] not null default '{}',
  favourite boolean not null default false,
  linked_reading date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.mood_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  mood text not null,
  logged_at timestamptz not null default now()
);

create table public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  system text not null default 'tropical',
  house_system text not null default 'whole',
  show_degrees boolean not null default true,
  show_aspects boolean not null default true,
  dark boolean not null default false,
  language text not null default 'English',
  journal_lock boolean not null default false
);

create table public.notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  daily_reading boolean not null default false,
  daily_time time not null default '08:00'
);

create table public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text check (plan in ('monthly', 'annual')),
  status text not null default 'free' check (status in ('free', 'active', 'cancelled', 'expired')),
  provider text not null default 'sandbox',   -- 'revenuecat' in production
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);

-- Indexes for the hot paths
create index journal_entries_user_date_idx on public.journal_entries (user_id, entry_date desc);
create index daily_readings_user_date_idx on public.daily_readings (user_id, reading_date desc);
create index relationship_profiles_user_idx on public.relationship_profiles (user_id);

-- Row-level security: each user sees only their own rows.
do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'birth_details', 'birth_charts', 'planetary_positions',
    'daily_readings', 'saved_readings', 'relationship_profiles',
    'compatibility_readings', 'journal_entries', 'mood_logs',
    'user_preferences', 'notification_preferences', 'subscriptions'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- profiles keyed by id; everything else by user_id.
create policy "own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

do $$
declare t text;
begin
  foreach t in array array[
    'birth_details', 'birth_charts', 'planetary_positions', 'daily_readings',
    'saved_readings', 'relationship_profiles', 'compatibility_readings',
    'journal_entries', 'mood_logs', 'user_preferences',
    'notification_preferences', 'subscriptions'
  ] loop
    execute format(
      'create policy "own rows" on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
end $$;
