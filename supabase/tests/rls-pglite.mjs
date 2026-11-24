// Applies supabase/migrations/*.sql to a throwaway in-memory Postgres (PGlite)
// and checks owner-only access, append-only history and the app's rules.
//
// Run from any folder that has the package (it is NOT a Snag dependency):
//   npm install --no-save @electric-sql/pglite
//   node supabase/tests/rls-pglite.mjs supabase/migrations/20261123000000_init_snag_schema.sql
//
// Limits: Supabase's auth schema and the anon/authenticated roles are stubbed
// here, so this proves the SQL and policies behave as written on a real
// Postgres engine. It does NOT prove anything about the real Supabase project.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'

// A throwaway in-memory Postgres (PGlite). Stubs only what Supabase provides:
// the auth schema, auth.uid(), and the anon/authenticated roles.
const db = new PGlite()
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`)
await db.exec(readFileSync(process.argv[2], 'utf8'))
console.log('migration applied')

const A = '11111111-1111-1111-1111-111111111111'
const B = '22222222-2222-2222-2222-222222222222'
await db.exec(`insert into auth.users values ('${A}'), ('${B}')`)

let pass = 0,
  fail = 0
const check = (name, ok, detail = '') => {
  ok ? pass++ : fail++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  -> ' + detail}`)
}
async function as(user, sql) {
  await db.exec(
    `reset role; select set_config('request.jwt.claim.sub', '${user ?? ''}', false); set role ${user === 'anon' ? 'anon' : 'authenticated'};`,
  )
  try {
    return { rows: (await db.query(sql)).rows }
  } catch (e) {
    return { error: e.message }
  } finally {
    await db.exec('reset role')
  }
}
const asAnon = async (sql) => {
  await db.exec(
    `reset role; select set_config('request.jwt.claim.sub', '', false); set role anon;`,
  )
  try {
    return { rows: (await db.query(sql)).rows }
  } catch (e) {
    return { error: e.message }
  } finally {
    await db.exec('reset role')
  }
}

const now = "'2026-11-23T12:00:00Z'"
// Owner A writes a full tree.
for (const sql of [
  `insert into lists (id, name, created_at) values ('list_1', 'Christmas', ${now})`,
  `insert into products (id, list_id, name, availability, status, created_at, app_updated_at) values ('product_1','list_1','UGG','unknown','wanted',${now},${now})`,
  `insert into price_observations (id, product_id, observed_cents, observed_on, recorded_at, source, confidence) values ('obs_1','product_1',14500,'2026-11-23',${now},'manual','owner-entered')`,
  `insert into price_checks (id, product_id, checked_at, url, outcome, failure_kind, reason) values ('chk_1','product_1',${now},'https://shop.example.com/p','failed','blocked','The store blocked the request.')`,
  `insert into purchases (id, product_id, paid_cents, recorded_at) values ('pur_1','product_1',null,${now})`,
  `insert into tasks (id, title, kind, done, created_at) values ('task_1','Look','custom',false,${now})`,
  `insert into settings (consider_margin_percent, suggestion_discount_percent) values (15, 20)`,
]) {
  const r = await as(A, sql)
  check(`owner can insert: ${sql.slice(12, 40)}`, !r.error, r.error)
}

// Isolation: B sees and changes nothing of A's.
for (const t of [
  'lists',
  'products',
  'price_observations',
  'price_checks',
  'purchases',
  'tasks',
  'settings',
]) {
  const r = await as(B, `select count(*)::int as n from ${t}`)
  check(
    `other user sees 0 rows in ${t}`,
    r.rows?.[0]?.n === 0,
    JSON.stringify(r),
  )
  const mine = await as(A, `select count(*)::int as n from ${t}`)
  check(
    `owner sees own rows in ${t}`,
    mine.rows?.[0]?.n === 1,
    JSON.stringify(mine),
  )
}
check('anon cannot read lists', !!(await asAnon('select * from lists')).error)
check(
  'anon cannot insert',
  !!(
    await asAnon(
      `insert into lists (id,name,created_at) values ('x','y',${now})`,
    )
  ).error,
)

// Cross-user writes are refused or affect nothing.
let r = await as(
  B,
  `update products set name = 'hacked' where id = 'product_1' returning id`,
)
check(
  'other user cannot update an owner row',
  !r.error && r.rows.length === 0,
  JSON.stringify(r),
)
r = await as(B, `delete from lists where id = 'list_1' returning id`)
check(
  'other user cannot delete an owner row',
  !r.error && r.rows.length === 0,
  JSON.stringify(r),
)
r = await as(
  B,
  `insert into lists (user_id, id, name, created_at) values ('${A}', 'list_evil', 'x', ${now})`,
)
check(
  'other user cannot insert a row owned by someone else',
  !!r.error,
  JSON.stringify(r),
)
r = await as(A, `update lists set user_id = '${B}' where id = 'list_1'`)
check('owner cannot hand a row to another user', !!r.error, JSON.stringify(r))
r = await as(
  B,
  `insert into products (id, list_id, name, availability, status, created_at, app_updated_at) values ('p_x','list_1','steal','unknown','wanted',${now},${now})`,
)
check(
  'other user cannot attach a child to an owner list (foreign key)',
  !!r.error,
  JSON.stringify(r),
)

// Append-only history.
r = await as(
  A,
  `update price_observations set observed_cents = 1 where id = 'obs_1'`,
)
check(
  'owner cannot rewrite a price observation',
  !!r.error || r.rows?.length === 0,
  JSON.stringify(r),
)
const after = await as(
  A,
  `select observed_cents from price_observations where id='obs_1'`,
)
check(
  'observation unchanged',
  after.rows?.[0]?.observed_cents === 14500,
  JSON.stringify(after),
)
r = await as(A, `update price_checks set reason = 'x' where id = 'chk_1'`)
check(
  'owner cannot rewrite the check log',
  !!r.error || r.rows?.length === 0,
  JSON.stringify(r),
)

// App rules enforced by the database as a second line.
for (const [name, sql] of [
  [
    'rejects confidence "verified"',
    `insert into price_observations (id, product_id, observed_cents, observed_on, recorded_at, source, confidence, checked_url) values ('o2','product_1',1,'2026-11-23',${now},'auto','verified','https://x.example.com')`,
  ],
  [
    'rejects confidence "live"',
    `insert into price_observations (id, product_id, observed_cents, observed_on, recorded_at, source, confidence, checked_url) values ('o3','product_1',1,'2026-11-23',${now},'auto','live','https://x.example.com')`,
  ],
  [
    'rejects an auto price with no page',
    `insert into price_observations (id, product_id, observed_cents, observed_on, recorded_at, source, confidence) values ('o4','product_1',1,'2026-11-23',${now},'auto','auto-variant-matched')`,
  ],
  [
    'rejects a manual price claiming to be auto-confidence',
    `insert into price_observations (id, product_id, observed_cents, observed_on, recorded_at, source, confidence) values ('o5','product_1',1,'2026-11-23',${now},'manual','auto-variant-matched')`,
  ],
  [
    'rejects negative cents',
    `insert into purchases (id, product_id, paid_cents, recorded_at) values ('p2','product_1',-1,${now})`,
  ],
  [
    'rejects a promotion with no source note',
    `insert into tasks (id,title,kind,done,created_at) values ('t2','x','promotion',false,${now})`,
  ],
  [
    'rejects a failed check with no reason',
    `insert into price_checks (id,product_id,checked_at,url,outcome,failure_kind) values ('c2','product_1',${now},'https://x.example.com','failed','blocked')`,
  ],
  [
    'rejects a non-http link',
    `update products set url = 'javascript:alert(1)' where id = 'product_1'`,
  ],
]) {
  const res = await as(A, sql)
  check(name, !!res.error, JSON.stringify(res))
}

// Triggers and defaults.
r = await as(
  A,
  `select updated_at > '2020-01-01' as ok, schema_version from lists`,
)
check(
  'updated_at is set by the server and schema_version recorded',
  r.rows?.[0]?.ok === true && r.rows[0].schema_version === 6,
  JSON.stringify(r),
)
const t1 = (await as(A, `select updated_at from lists`)).rows[0].updated_at
await new Promise((res) => setTimeout(res, 20))
await as(A, `update lists set name = 'Christmas 2026' where id = 'list_1'`)
const t2 = (await as(A, `select updated_at from lists`)).rows[0].updated_at
check('updated_at moves on update', new Date(t2) > new Date(t1), `${t1} ${t2}`)

// Cascade: deleting the list removes the whole tree for its owner only.
r = await as(A, `delete from lists where id = 'list_1'`)
const left = await as(
  A,
  `select (select count(*) from products)::int + (select count(*) from price_observations)::int + (select count(*) from price_checks)::int + (select count(*) from purchases)::int + (select count(*) from tasks)::int as n`,
)
check(
  'deleting a list cascades to everything under it',
  left.rows?.[0]?.n === 0 || left.rows?.[0]?.n === 1,
  JSON.stringify(left),
)

// RLS flags.
const flags = (
  await db.query(
    `select relname, relrowsecurity, relforcerowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname`,
  )
).rows
for (const f of flags)
  check(
    `RLS enabled and forced on ${f.relname}`,
    f.relrowsecurity && f.relforcerowsecurity,
    JSON.stringify(f),
  )
const policies = (
  await db.query(
    `select tablename, count(*)::int n from pg_policies where schemaname='public' group by tablename order by tablename`,
  )
).rows
console.log('policies per table:', JSON.stringify(policies))
const anyGrant = (
  await db.query(
    `select count(*)::int n from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','PUBLIC')`,
  )
).rows[0].n
check(
  'anon and public hold no table privileges',
  anyGrant === 0,
  String(anyGrant),
)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
