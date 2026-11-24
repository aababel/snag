-- Snag cloud schema, version 6 (mirrors src/domain/schema.ts; see docs/SUPABASE_MAPPING.md).
--
-- Security model, stated explicitly (nothing here relies on project defaults):
--   * every table has row level security ENABLED and FORCED,
--   * `anon` and `public` get no privileges at all,
--   * `authenticated` gets only the privileges listed below,
--   * every policy is owner-only: user_id = (select auth.uid()),
--   * user_id is filled from the session by default and can never be changed.
--
-- Ids are chosen by the app (for example 'product_3f2a...' or the seed's
-- 'product_seed-...'), so they are only unique per owner: primary keys are
-- (user_id, id) and foreign keys include user_id.

-- ---------------------------------------------------------------------------
-- Shared trigger functions
-- ---------------------------------------------------------------------------

create or replace function public.snag_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- The server clock, not the client's, decides "last write" for sync.
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.snag_lock_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'user_id cannot be changed';
  end if;
  return new;
end;
$$;

create or replace function public.snag_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% is append-only: a correction is a new row', tg_table_name;
end;
$$;

-- ---------------------------------------------------------------------------
-- lists
-- ---------------------------------------------------------------------------

create table public.lists (
  user_id        uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id             text        not null check (char_length(id) between 1 and 100),
  name           text        not null check (char_length(btrim(name)) between 1 and 200),
  occasion       text        check (occasion is null or char_length(btrim(occasion)) between 1 and 200),
  created_at     timestamptz not null,
  updated_at     timestamptz not null default now(),
  schema_version integer     not null default 6,
  primary key (user_id, id)
);

-- ---------------------------------------------------------------------------
-- products
-- ---------------------------------------------------------------------------

create table public.products (
  user_id          uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id               text        not null check (char_length(id) between 1 and 100),
  list_id          text        not null,
  name             text        not null check (char_length(btrim(name)) between 1 and 200),
  color            text        check (color is null or char_length(btrim(color)) between 1 and 200),
  size             text        check (size is null or char_length(btrim(size)) between 1 and 200),
  retailer         text        check (retailer is null or char_length(btrim(retailer)) between 1 and 200),
  url              text        check (url is null or (char_length(url) <= 2048 and url ~* '^https?://')),
  image_url        text        check (image_url is null or (char_length(image_url) <= 2048 and image_url ~* '^https?://')),
  -- Money is integer cents. NULL means "not set" and is never zero.
  reference_cents  bigint      check (reference_cents is null or reference_cents between 0 and 9999999999),
  target_cents     bigint      check (target_cents is null or target_cents between 0 and 9999999999),
  consider_cents   bigint      check (consider_cents is null or consider_cents between 0 and 9999999999),
  availability     text        not null check (availability in ('in-stock', 'out-of-stock', 'unknown')),
  status           text        not null check (status in ('wanted', 'purchased', 'skipped')),
  notes            text        check (notes is null or char_length(btrim(notes)) between 1 and 2000),
  created_at       timestamptz not null,
  -- The app's own `updatedAt` for the item. `updated_at` below is the server's.
  app_updated_at   timestamptz not null,
  updated_at       timestamptz not null default now(),
  schema_version   integer     not null default 6,
  primary key (user_id, id),
  foreign key (user_id, list_id) references public.lists (user_id, id) on delete cascade,
  check (consider_cents is null or target_cents is null or consider_cents >= target_cents)
);

-- ---------------------------------------------------------------------------
-- price_observations (append-only)
-- ---------------------------------------------------------------------------

create table public.price_observations (
  user_id           uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id                text        not null check (char_length(id) between 1 and 100),
  product_id        text        not null,
  observed_cents    bigint      not null check (observed_cents between 0 and 9999999999),
  observed_on       date        not null,
  retailer          text        check (retailer is null or char_length(btrim(retailer)) between 1 and 200),
  note              text        check (note is null or char_length(btrim(note)) between 1 and 2000),
  recorded_at       timestamptz not null,
  source            text        not null check (source in ('manual', 'auto')),
  -- No 'live' and no 'verified': an automatic reading is only what a page said.
  confidence        text        not null check (confidence in ('owner-entered', 'auto-variant-not-confirmed', 'auto-variant-matched')),
  checked_url       text        check (checked_url is null or (char_length(checked_url) <= 2048 and checked_url ~* '^https?://')),
  page_availability text        check (page_availability is null or page_availability in ('in-stock', 'out-of-stock', 'unknown')),
  updated_at        timestamptz not null default now(),
  schema_version    integer     not null default 6,
  primary key (user_id, id),
  foreign key (user_id, product_id) references public.products (user_id, id) on delete cascade,
  -- Same rule as priceObservationSchema.
  check (
    case source
      when 'manual' then confidence = 'owner-entered' and checked_url is null and page_availability is null
      else confidence <> 'owner-entered' and checked_url is not null
    end
  )
);

-- ---------------------------------------------------------------------------
-- price_checks (the automatic check log; append-only)
-- ---------------------------------------------------------------------------

create table public.price_checks (
  user_id        uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id             text        not null check (char_length(id) between 1 and 100),
  product_id     text        not null,
  checked_at     timestamptz not null,
  url            text        not null check (char_length(url) <= 2048 and url ~* '^https?://'),
  outcome        text        not null check (outcome in ('ok', 'failed')),
  failure_kind   text        check (failure_kind is null or failure_kind in (
                   'invalid-url', 'robots-disallowed', 'blocked', 'not-found', 'http-error',
                   'not-html', 'timeout', 'unreachable', 'rate-limited', 'no-price',
                   'price-range', 'unsupported-currency', 'malformed', 'unavailable')),
  reason         text        check (reason is null or char_length(btrim(reason)) between 1 and 300),
  observation_id text,
  updated_at     timestamptz not null default now(),
  schema_version integer     not null default 6,
  primary key (user_id, id),
  foreign key (user_id, product_id) references public.products (user_id, id) on delete cascade,
  foreign key (user_id, observation_id) references public.price_observations (user_id, id) on delete cascade,
  -- Same rule as priceCheckSchema.
  check (
    case outcome
      when 'ok' then observation_id is not null and failure_kind is null and reason is null
      else observation_id is null and failure_kind is not null and reason is not null
    end
  )
);

-- ---------------------------------------------------------------------------
-- purchases
-- ---------------------------------------------------------------------------

create table public.purchases (
  user_id         uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id              text        not null check (char_length(id) between 1 and 100),
  product_id      text        not null,
  purchased_on    date,
  -- NULL: bought, but what was paid was never recorded. Never guessed.
  paid_cents      bigint      check (paid_cents is null or paid_cents between 0 and 9999999999),
  tax_cents       bigint      check (tax_cents is null or tax_cents between 0 and 9999999999),
  shipping_cents  bigint      check (shipping_cents is null or shipping_cents between 0 and 9999999999),
  return_deadline date,
  retailer        text        check (retailer is null or char_length(btrim(retailer)) between 1 and 200),
  note            text        check (note is null or char_length(btrim(note)) between 1 and 2000),
  recorded_at     timestamptz not null,
  updated_at      timestamptz not null default now(),
  schema_version  integer     not null default 6,
  primary key (user_id, id),
  foreign key (user_id, product_id) references public.products (user_id, id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- tasks
-- ---------------------------------------------------------------------------

create table public.tasks (
  user_id        uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id             text        not null check (char_length(id) between 1 and 100),
  title          text        not null check (char_length(btrim(title)) between 1 and 200),
  kind           text        not null check (kind in ('price-check', 'purchase', 'promotion', 'custom')),
  due_on         date,
  product_id     text,
  done           boolean     not null,
  completed_at   timestamptz,
  source_note    text        check (source_note is null or char_length(btrim(source_note)) between 1 and 2000),
  created_at     timestamptz not null,
  updated_at     timestamptz not null default now(),
  schema_version integer     not null default 6,
  primary key (user_id, id),
  foreign key (user_id, product_id) references public.products (user_id, id) on delete cascade,
  -- A promotion must say who announced it.
  check (kind <> 'promotion' or source_note is not null)
);

-- ---------------------------------------------------------------------------
-- settings (one row per owner)
-- ---------------------------------------------------------------------------

create table public.settings (
  user_id                      uuid        primary key default auth.uid() references auth.users (id) on delete cascade,
  budget_cents                 bigint      check (budget_cents is null or budget_cents between 0 and 9999999999),
  consider_margin_percent      integer     not null check (consider_margin_percent between 0 and 100),
  suggestion_discount_percent  integer     not null check (suggestion_discount_percent between 1 and 90),
  updated_at                   timestamptz not null default now(),
  schema_version               integer     not null default 6
);

-- ---------------------------------------------------------------------------
-- Indexes (the composite primary keys already cover user_id + id lookups;
-- these cover foreign keys and per-owner scans)
-- ---------------------------------------------------------------------------

create index products_list_idx            on public.products (user_id, list_id);
create index price_observations_prod_idx  on public.price_observations (user_id, product_id, observed_on);
create index price_checks_prod_idx        on public.price_checks (user_id, product_id, checked_at);
create index price_checks_obs_idx         on public.price_checks (user_id, observation_id) where observation_id is not null;
create index purchases_prod_idx           on public.purchases (user_id, product_id);
create index tasks_prod_idx               on public.tasks (user_id, product_id) where product_id is not null;
create index tasks_due_idx                on public.tasks (user_id, due_on);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create trigger lists_touch              before insert or update on public.lists              for each row execute function public.snag_touch_updated_at();
create trigger products_touch           before insert or update on public.products           for each row execute function public.snag_touch_updated_at();
create trigger price_observations_touch before insert on public.price_observations           for each row execute function public.snag_touch_updated_at();
create trigger price_checks_touch       before insert on public.price_checks                  for each row execute function public.snag_touch_updated_at();
create trigger purchases_touch          before insert or update on public.purchases          for each row execute function public.snag_touch_updated_at();
create trigger tasks_touch              before insert or update on public.tasks              for each row execute function public.snag_touch_updated_at();
create trigger settings_touch           before insert or update on public.settings           for each row execute function public.snag_touch_updated_at();

create trigger lists_lock_owner         before update on public.lists         for each row execute function public.snag_lock_owner();
create trigger products_lock_owner      before update on public.products      for each row execute function public.snag_lock_owner();
create trigger purchases_lock_owner     before update on public.purchases     for each row execute function public.snag_lock_owner();
create trigger tasks_lock_owner         before update on public.tasks         for each row execute function public.snag_lock_owner();
create trigger settings_lock_owner      before update on public.settings      for each row execute function public.snag_lock_owner();

-- History is append-only: no update, ever, even by the owner.
create trigger price_observations_append_only before update on public.price_observations for each row execute function public.snag_append_only();
create trigger price_checks_append_only       before update on public.price_checks       for each row execute function public.snag_append_only();

-- ---------------------------------------------------------------------------
-- Row level security, explicit on every table
-- ---------------------------------------------------------------------------

alter table public.lists              enable row level security;
alter table public.products           enable row level security;
alter table public.price_observations enable row level security;
alter table public.price_checks       enable row level security;
alter table public.purchases          enable row level security;
alter table public.tasks              enable row level security;
alter table public.settings           enable row level security;

-- FORCE applies the policies to the table owner as well.
alter table public.lists              force row level security;
alter table public.products           force row level security;
alter table public.price_observations force row level security;
alter table public.price_checks       force row level security;
alter table public.purchases          force row level security;
alter table public.tasks              force row level security;
alter table public.settings           force row level security;

-- Do not depend on "grant API access to new tables automatically".
revoke all on public.lists, public.products, public.price_observations,
              public.price_checks, public.purchases, public.tasks, public.settings
  from anon, public;

grant select, insert, update, delete on public.lists, public.products,
      public.purchases, public.tasks, public.settings to authenticated;
-- Append-only tables: no UPDATE privilege (the trigger above is a second lock).
grant select, insert, delete on public.price_observations, public.price_checks to authenticated;

-- lists
create policy lists_select on public.lists for select to authenticated using (user_id = (select auth.uid()));
create policy lists_insert on public.lists for insert to authenticated with check (user_id = (select auth.uid()));
create policy lists_update on public.lists for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy lists_delete on public.lists for delete to authenticated using (user_id = (select auth.uid()));

-- products
create policy products_select on public.products for select to authenticated using (user_id = (select auth.uid()));
create policy products_insert on public.products for insert to authenticated with check (user_id = (select auth.uid()));
create policy products_update on public.products for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy products_delete on public.products for delete to authenticated using (user_id = (select auth.uid()));

-- price_observations: select, insert, delete (no update policy: append-only)
create policy price_observations_select on public.price_observations for select to authenticated using (user_id = (select auth.uid()));
create policy price_observations_insert on public.price_observations for insert to authenticated with check (user_id = (select auth.uid()));
create policy price_observations_delete on public.price_observations for delete to authenticated using (user_id = (select auth.uid()));

-- price_checks: select, insert, delete (no update policy: append-only)
create policy price_checks_select on public.price_checks for select to authenticated using (user_id = (select auth.uid()));
create policy price_checks_insert on public.price_checks for insert to authenticated with check (user_id = (select auth.uid()));
create policy price_checks_delete on public.price_checks for delete to authenticated using (user_id = (select auth.uid()));

-- purchases
create policy purchases_select on public.purchases for select to authenticated using (user_id = (select auth.uid()));
create policy purchases_insert on public.purchases for insert to authenticated with check (user_id = (select auth.uid()));
create policy purchases_update on public.purchases for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy purchases_delete on public.purchases for delete to authenticated using (user_id = (select auth.uid()));

-- tasks
create policy tasks_select on public.tasks for select to authenticated using (user_id = (select auth.uid()));
create policy tasks_insert on public.tasks for insert to authenticated with check (user_id = (select auth.uid()));
create policy tasks_update on public.tasks for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy tasks_delete on public.tasks for delete to authenticated using (user_id = (select auth.uid()));

-- settings
create policy settings_select on public.settings for select to authenticated using (user_id = (select auth.uid()));
create policy settings_insert on public.settings for insert to authenticated with check (user_id = (select auth.uid()));
create policy settings_update on public.settings for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy settings_delete on public.settings for delete to authenticated using (user_id = (select auth.uid()));
