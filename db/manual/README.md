# Database migrations

## Option 1 — the order function only

**`FIX_ORDER_FUNCTION.sql`** — paste into Supabase → SQL Editor → New query → Run.

Replaces exactly one function, `public.gp_place_order`. It adds no columns,
touches no accounts, and changes no security policy.

Fixes the reason every checkout fails — the live function still calls
`gen_random_bytes`, which does not exist here:

```
function gen_random_bytes(integer) does not exist
```

It also sends `quantity` alongside `qty` to `gp_offer_savings`. The helper
currently in the database reads `quantity`, so buy-one-get-one offers were
silently saving 0.00.

Safe to run repeatedly.

## Option 2 — everything in one file

**`FIX_ALL_DATABASE.sql`** — paste the whole thing and Run.

Safe to run more than once. Every statement is written to be repeatable.

It fixes, in one go:

1. the order columns and the `offers` table that are missing
2. `gp_place_order`, which still calls `gen_random_bytes` and therefore fails
   every checkout with `function gen_random_bytes(integer) does not exist`
3. email on customer accounts, so sign up and log in work by email
4. the tables the public browser key can currently read and write, including
   customer names, phones, addresses and password hashes

The file ends with a verification block. `order function no longer calls
gen_random_bytes` must come back `true` — that is the line proving the fix landed.

Both files end with checks that must read `true`.

## Do not run these

They are earlier drafts, kept only for history. Several will **undo** the fix or
leave the database in a worse state than it is now.

| File | Why not |
| --- | --- |
| `step7_place_order.sql` | The 2026-09-28 order function. This is the version that calls `gen_random_bytes` and is the reason checkout fails. Running it puts the broken function back. |
| `FIX3.sql` | Tries to fix the same error by pointing `gp_place_order` at `search_path = 'extensions'`. That hides `gen_random_bytes` but leaves the function unable to resolve unqualified table references, so it fails differently. |
| `LOCK_IT_DOWN.sql` | The first attempt at the security lockdown. It only drops the policies it knows about, so any policy added later survives. `FIX_ALL_DATABASE.sql` removes every policy on the managed tables first, then re-grants exactly what is needed. |
| `PASTE_THIS.sql` | Superseded. Kept because `FIX_ALL_DATABASE.sql` is generated from it; run the consolidated file instead. |
| `ADD_EMAIL.sql` | Subsumed by `FIX_ALL_DATABASE.sql`. |
| `step6_sales_offers.sql` | Subseded by the offers section of `FIX_ALL_DATABASE.sql`. |
| `step0`–`step7_cleanup.sql`, `FIX_STOCK.sql` | Single-purpose drafts already covered by the consolidated file. |

## Why the agent cannot run this

The project only has the Supabase **anon** key. It cannot create functions,
alter tables, or change grants — those need the `service_role` key, the database
password, or a human in the SQL Editor.