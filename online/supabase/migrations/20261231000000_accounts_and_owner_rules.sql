-- The tables of the online edition. They hold the same columns as the phone's own database
-- (mobile/src/local/schema.js), plus an owner. online/tests/database.test.js checks both.
--
-- Every record belongs to one person. The key of each table starts with the owner, and so does every
-- reference, so a record cannot even point at something that belongs to someone else.
-- The schema is not one that Supabase publishes on the web. Only our own function reads it.
create schema ledger;
revoke all on schema ledger from public;
grant usage on schema ledger to authenticated;

create table ledger.profile (
  "ownerId" uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) <= 80), timezone text not null default 'Asia/Kolkata', currency text not null default 'INR',
  "paydayDay" integer check ("paydayDay" between 1 and 31), theme text not null default 'system', "hideAmounts" integer not null default 0 check ("hideAmounts" in (0, 1)),
  "onboardedAt" text, "largeAmounts" integer not null default 0 check ("largeAmounts" in (0, 1))
);
create table ledger.accounts (
  "ownerId" uuid not null default auth.uid() references auth.users (id) on delete cascade, id text not null,
  name text not null, type text not null check (type in ('cash', 'savings', 'credit')), "openingPaise" bigint not null, "creditLimitPaise" bigint,
  archived integer not null default 0 check (archived in (0, 1)), "createdAt" text not null, "idempotencyKey" text, "requestHash" text,
  "upiId" text, "otherUpiIds" text not null default '[]',
  primary key ("ownerId", id), unique ("ownerId", "idempotencyKey")
);
create table ledger.statements (
  "ownerId" uuid not null default auth.uid() references auth.users (id) on delete cascade, id text not null,
  "accountId" text not null, "statementDate" text not null, "dueDate" text not null,
  "balancePaise" bigint not null check ("balancePaise" >= 0), "minimumDuePaise" bigint not null check ("minimumDuePaise" >= 0),
  primary key ("ownerId", id), unique ("ownerId", "accountId", "statementDate"),
  foreign key ("ownerId", "accountId") references ledger.accounts ("ownerId", id) on delete cascade
);
create table ledger.categories (
  "ownerId" uuid not null default auth.uid() references auth.users (id) on delete cascade, id text not null,
  kind text not null check (kind in ('expense', 'income')), name text not null, "nameKey" text not null, icon text not null,
  archived integer not null default 0 check (archived in (0, 1)),
  primary key ("ownerId", id), unique ("ownerId", kind, "nameKey")
);
create table ledger.commitments (
  "ownerId" uuid not null default auth.uid() references auth.users (id) on delete cascade, id text not null,
  name text not null, kind text not null, "amountPaise" bigint not null check ("amountPaise" > 0), "categoryId" text not null, "accountId" text not null,
  "dayOfMonth" integer not null, "firstMonth" text not null, "intervalMonths" integer not null, instalments integer, note text not null default '', "stoppedOn" text,
  "idempotencyKey" text, "requestHash" text,
  primary key ("ownerId", id), unique ("ownerId", "idempotencyKey"),
  foreign key ("ownerId", "categoryId") references ledger.categories ("ownerId", id),
  foreign key ("ownerId", "accountId") references ledger.accounts ("ownerId", id)
);
create table ledger.occurrences (
  "ownerId" uuid not null default auth.uid() references auth.users (id) on delete cascade, id text not null,
  "commitmentId" text not null, period text not null, number integer not null, "dueDate" text not null, "amountPaise" bigint not null check ("amountPaise" > 0),
  adjusted integer not null default 0 check (adjusted in (0, 1)), skipped integer not null default 0 check (skipped in (0, 1)),
  primary key ("ownerId", id), unique ("ownerId", "commitmentId", period),
  foreign key ("ownerId", "commitmentId") references ledger.commitments ("ownerId", id) on delete cascade
);
create table ledger.transactions (
  "ownerId" uuid not null default auth.uid() references auth.users (id) on delete cascade, id text not null,
  type text not null check (type in ('expense', 'income', 'refund', 'transfer', 'repayment', 'payback')), "amountPaise" bigint not null check ("amountPaise" > 0),
  "occurredAt" text not null, "localDate" text not null, "accountId" text not null, "toAccountId" text, "categoryId" text,
  merchant text not null default '', note text not null default '', method text not null, "refundOfId" text, "occurrenceId" text,
  version integer not null default 1, "createdAt" text not null, "idempotencyKey" text, "requestHash" text,
  "sharedPaise" bigint not null default 0, shares text not null default '[]', "shareOfId" text, "shareId" text, "upiId" text,
  primary key ("ownerId", id), unique ("ownerId", "idempotencyKey"),
  check ("sharedPaise" >= 0 and "sharedPaise" <= "amountPaise"),
  check ((type in ('transfer', 'repayment')) = ("toAccountId" is not null)),
  check ((type = 'payback') = ("shareOfId" is not null)),
  foreign key ("ownerId", "accountId") references ledger.accounts ("ownerId", id),
  foreign key ("ownerId", "toAccountId") references ledger.accounts ("ownerId", id),
  foreign key ("ownerId", "categoryId") references ledger.categories ("ownerId", id),
  foreign key ("ownerId", "refundOfId") references ledger.transactions ("ownerId", id),
  foreign key ("ownerId", "occurrenceId") references ledger.occurrences ("ownerId", id),
  foreign key ("ownerId", "shareOfId") references ledger.transactions ("ownerId", id)
);
create index on ledger.transactions ("ownerId", "localDate" desc, "occurredAt" desc);
create index on ledger.transactions ("ownerId", "accountId", "localDate");
create index on ledger.transactions ("ownerId", "toAccountId", "localDate");
create index on ledger.transactions ("ownerId", "categoryId", "localDate");
create index on ledger.transactions ("ownerId", "occurrenceId");
create index on ledger.transactions ("ownerId", "refundOfId");
create index on ledger.transactions ("ownerId", "shareOfId");
create table ledger.budgets (
  "ownerId" uuid not null default auth.uid() references auth.users (id) on delete cascade, id text not null,
  month text not null, "categoryId" text not null, "limitPaise" bigint not null check ("limitPaise" > 0),
  primary key ("ownerId", id), unique ("ownerId", month, "categoryId"),
  foreign key ("ownerId", "categoryId") references ledger.categories ("ownerId", id)
);
create table ledger.goals (
  "ownerId" uuid not null default auth.uid() references auth.users (id) on delete cascade, id text not null,
  name text not null, "targetPaise" bigint not null check ("targetPaise" > 0), "targetDate" text, note text not null default '', "createdAt" text not null,
  "idempotencyKey" text, "requestHash" text, picture text not null default 'target', colour integer,
  primary key ("ownerId", id), unique ("ownerId", "idempotencyKey")
);
create table ledger.goal_entries (
  "ownerId" uuid not null default auth.uid() references auth.users (id) on delete cascade, id text not null,
  "goalId" text not null, kind text not null check (kind in ('contribution', 'withdrawal')), "amountPaise" bigint not null check ("amountPaise" > 0),
  "accountId" text not null, date text not null, note text not null default '', "idempotencyKey" text, "requestHash" text,
  primary key ("ownerId", id), unique ("ownerId", "idempotencyKey"),
  foreign key ("ownerId", "goalId") references ledger.goals ("ownerId", id) on delete cascade,
  foreign key ("ownerId", "accountId") references ledger.accounts ("ownerId", id)
);

-- A view normally reads with the rights of whoever made it. This one reads with the rights of whoever asks.
create view ledger.effects with (security_invoker = true) as
  select "ownerId", "accountId", case when type in ('income', 'refund', 'payback') then "amountPaise" else -"amountPaise" end as "deltaPaise", "localDate" from ledger.transactions
  union all select "ownerId", "toAccountId", "amountPaise", "localDate" from ledger.transactions where "toAccountId" is not null;

-- The same rule on every table: a signed-in person reaches their own records and nothing else.
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'ledger' loop
    execute format('alter table ledger.%I enable row level security', t);
    execute format('alter table ledger.%I force row level security', t);
    execute format('create policy "own records" on ledger.%I for all to authenticated using ("ownerId" = (select auth.uid())) with check ("ownerId" = (select auth.uid()))', t);
    execute format('grant select, insert, update, delete on ledger.%I to authenticated', t);
  end loop;
end $$;
grant select on ledger.effects to authenticated;

-- Everyone starts with a profile that holds the name typed at registration.
create function ledger.start_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into ledger.profile ("ownerId", name) values (new.id, left(btrim(coalesce(new.raw_user_meta_data ->> 'name', '')), 80));
  return new;
end $$;
revoke execute on function ledger.start_profile() from public;
-- The owner of the tables also follows the owner rule, so the one record above needs a rule of its own.
do $$ begin
  execute format('create policy "first profile" on ledger.profile for insert to %I with check (true)', current_user);
end $$;
create trigger start_profile after insert on auth.users for each row execute function ledger.start_profile();

-- Deletes the person who asks, and with them every record above. It only works within five minutes of
-- typing the password, so a phone left unlocked is not enough.
create function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
declare typed bigint;
begin
  if auth.uid() is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  select max((way ->> 'timestamp')::bigint) into typed from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) as way where way ->> 'method' = 'password';
  if typed is null or typed < extract(epoch from now()) - 300 then raise exception 'Type your password again.' using errcode = '42501', hint = 'password_needed'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
