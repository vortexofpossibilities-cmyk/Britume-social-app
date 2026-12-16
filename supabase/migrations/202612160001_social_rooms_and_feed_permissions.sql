-- BRITUME social direction: mixed social rooms and controlled feed publishing.
-- Apply this migration in the Supabase SQL editor before using Rooms.

create table if not exists public.feed_publishers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  active boolean not null default true,
  granted_by uuid references auth.users(id),
  granted_at timestamptz not null default now()
);
alter table public.feed_publishers enable row level security;
revoke all on public.feed_publishers from public, anon, authenticated;

create or replace function public.can_publish_britume_feed()
returns boolean language sql stable security definer
set search_path = pg_catalog, public
as $$
  select public.is_britume_admin() or exists (
    select 1 from public.feed_publishers fp
    where fp.user_id = auth.uid() and fp.active = true
  );
$$;
revoke all on function public.can_publish_britume_feed() from public, anon;
grant execute on function public.can_publish_britume_feed() to authenticated;

drop policy if exists "Create own posts" on public.posts;
create policy "Only approved publishers can create feed posts" on public.posts
for insert to authenticated
with check (user_id = auth.uid() and public.can_publish_britume_feed());
drop policy if exists "Update own posts" on public.posts;
create policy "Only approved publishers can update feed posts" on public.posts
for update to authenticated
using (user_id = auth.uid() and public.can_publish_britume_feed())
with check (user_id = auth.uid() and public.can_publish_britume_feed());

create table if not exists public.social_rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 70),
  description text not null default '' check (char_length(description) <= 240),
  created_by uuid not null references auth.users(id) on delete cascade,
  visibility text not null default 'public' check (visibility in ('public','private')),
  created_at timestamptz not null default now()
);
create index if not exists social_rooms_created_at_idx on public.social_rooms(created_at desc);

create table if not exists public.social_room_members (
  room_id uuid not null references public.social_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('host','moderator','member')),
  joined_at timestamptz not null default now(),
  primary key (room_id,user_id)
);
create index if not exists social_room_members_user_idx on public.social_room_members(user_id);

-- Add the creator as host automatically; clients cannot grant themselves host status.
create or replace function public.add_britume_room_host()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.social_room_members (room_id, user_id, role)
  values (new.id, new.created_by, 'host')
  on conflict (room_id, user_id) do nothing;
  return new;
end;
$$;
drop trigger if exists add_britume_room_host_after_create on public.social_rooms;
create trigger add_britume_room_host_after_create
after insert on public.social_rooms
for each row execute function public.add_britume_room_host();

create table if not exists public.social_room_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.social_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 3000),
  created_at timestamptz not null default now()
);
create index if not exists social_room_messages_room_time_idx on public.social_room_messages(room_id,created_at);

alter table public.social_rooms enable row level security;
alter table public.social_room_members enable row level security;
alter table public.social_room_messages enable row level security;

drop policy if exists "Read public rooms" on public.social_rooms;
create policy "Read public rooms" on public.social_rooms for select to authenticated
using (visibility = 'public' or created_by = auth.uid() or exists (
  select 1 from public.social_room_members m where m.room_id = id and m.user_id = auth.uid()
));
drop policy if exists "Create own rooms" on public.social_rooms;
create policy "Create own rooms" on public.social_rooms for insert to authenticated
with check (created_by = auth.uid());
drop policy if exists "Host updates own rooms" on public.social_rooms;
create policy "Host updates own rooms" on public.social_rooms for update to authenticated
using (created_by = auth.uid()) with check (created_by = auth.uid());
drop policy if exists "Host deletes own rooms" on public.social_rooms;
create policy "Host deletes own rooms" on public.social_rooms for delete to authenticated
using (created_by = auth.uid());

drop policy if exists "Read room members" on public.social_room_members;
create policy "Read room members" on public.social_room_members for select to authenticated
using (user_id = auth.uid());
drop policy if exists "Join public rooms" on public.social_room_members;
create policy "Join public rooms" on public.social_room_members for insert to authenticated
with check (user_id = auth.uid() and role = 'member' and exists (select 1 from public.social_rooms r where r.id = room_id and r.visibility = 'public'));
drop policy if exists "Leave own room membership" on public.social_room_members;
create policy "Leave own room membership" on public.social_room_members for delete to authenticated
using (user_id = auth.uid());

drop policy if exists "Read room messages as member" on public.social_room_messages;
create policy "Read room messages as member" on public.social_room_messages for select to authenticated
using (exists (select 1 from public.social_room_members m where m.room_id = social_room_messages.room_id and m.user_id = auth.uid()));
drop policy if exists "Send room messages as member" on public.social_room_messages;
create policy "Send room messages as member" on public.social_room_messages for insert to authenticated
with check (user_id = auth.uid() and exists (select 1 from public.social_room_members m where m.room_id = social_room_messages.room_id and m.user_id = auth.uid()));

grant select, insert, update, delete on public.social_rooms to authenticated;
grant select, insert, delete on public.social_room_members to authenticated;
grant select, insert on public.social_room_messages to authenticated;

-- Realtime is used for room text chat. Ignore duplicate publication membership.
do $$ begin
  alter publication supabase_realtime add table public.social_room_messages;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
