# Two-session owner-removal concurrency test

Run only against a disposable Supabase database after applying migrations 001 and 003–022.

This test requires two independent SQL sessions. Do not run it against production.

## Prepare fixtures (once)

Run as the database owner:

```sql
insert into public.organizations (id, name, slug)
values
  ('41000000-0000-4000-8000-000000000001', 'Owner guard RC', 'owner-guard-rc'),
  ('42000000-0000-4000-8000-000000000002', 'Owner guard RR', 'owner-guard-rr');

insert into auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
) values
  ('41000000-0000-4000-8000-000000000011', 'authenticated', 'authenticated', 'owner-a@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('41000000-0000-4000-8000-000000000012', 'authenticated', 'authenticated', 'owner-b@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('42000000-0000-4000-8000-000000000021', 'authenticated', 'authenticated', 'owner-c@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('42000000-0000-4000-8000-000000000022', 'authenticated', 'authenticated', 'owner-d@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now());

insert into public.organization_members (org_id, user_id, role) values
  ('41000000-0000-4000-8000-000000000001', '41000000-0000-4000-8000-000000000011', 'owner'),
  ('41000000-0000-4000-8000-000000000001', '41000000-0000-4000-8000-000000000012', 'owner'),
  ('42000000-0000-4000-8000-000000000002', '42000000-0000-4000-8000-000000000021', 'owner'),
  ('42000000-0000-4000-8000-000000000002', '42000000-0000-4000-8000-000000000022', 'owner');
```

## Case A — READ COMMITTED

1. Session A:
   ```sql
   begin isolation level read committed;
   delete from public.organization_members
    where org_id = '41000000-0000-4000-8000-000000000001'
      and user_id = '41000000-0000-4000-8000-000000000011';
   -- Keep the transaction open.
   ```
2. Session B, while A is still open:
   ```sql
   begin isolation level read committed;
   delete from public.organization_members
    where org_id = '41000000-0000-4000-8000-000000000001'
      and user_id = '41000000-0000-4000-8000-000000000012';
   -- This statement must wait for A's organization-scoped advisory lock.
   ```
3. Commit Session A. Session B must then fail with SQLSTATE `23514` and message `An organization must retain at least one owner`.
4. Roll back Session B if it remains open.

## Case B — REPEATABLE READ

Repeat the same order with organization `42000000-0000-4000-8000-000000000002` and its two owners, but use:

```sql
begin isolation level repeatable read;
```

for both sessions. After Session A commits, Session B must fail rather than remove the final owner. Depending on the point where PostgreSQL detects the stale row version, the expected failure may be a serialization error (SQLSTATE `40001`) from the organization-row write or the owner invariant (SQLSTATE `23514`).

## Verify

As the database owner:

```sql
select org_id, count(*) as owners
from public.organization_members
where role = 'owner'
  and org_id in (
    '41000000-0000-4000-8000-000000000001',
    '42000000-0000-4000-8000-000000000002'
  )
group by org_id
order by org_id;
```

Both organizations must retain exactly one owner. Record the PostgreSQL version, isolation level, and SQLSTATE for each session.

## Parent deletion check

On a separate disposable fixture, delete an organization as the database owner and verify its cascading membership deletion succeeds. This confirms the last-owner guard does not prevent an intentional parent-organization deletion.
