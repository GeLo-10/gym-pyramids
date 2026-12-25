# Gym Pyramids

A storefront and admin dashboard for a gym-apparel brand, built as a single-page React app on top of Supabase. Customers browse a catalogue with per-size and per-colour stock, apply offers and coupons, place orders, and track them afterwards. The owner manages products, stock, orders, offers, coupons, reviews, homepage content and settings from a dashboard behind Supabase Auth.

![Storefront](docs/screenshots/storefront.png)

## What it does

**Storefront**
- Product catalogue with per-size / per-colour stock, sale pricing, and a 360° photo viewer
- Cart and checkout with delivery priced by governorate, centre and area
- Automatic best-offer pricing (buy X get Y, percentage, fixed) and coupon codes
- Customer accounts: sign up, log in, see past orders, edit or cancel an order inside a 24-hour window
- Order tracking by token, English and Arabic copy, Meta Pixel events

**Admin dashboard** (16 screens behind Supabase Auth)
- Products, colours, sizes, stock matrices, media uploads
- Orders with status changes and stock reconciliation
- Offers, coupons, timed sales, reviews, printed-work requests
- Homepage sections, promo bar, floating decorations, site settings
- User roles, activity log, audit log

![Admin sign-in](docs/screenshots/admin-login.png)

## Stack

| Layer | Choice |
| --- | --- |
| UI | React 19, TypeScript, Tailwind CSS, lucide-react |
| Build | Vite 6 |
| 3D | three.js (the pyramid entrance) |
| Data | Supabase: Postgres, Storage, Auth |
| AI | Google Gemini via `@google/genai` (product descriptions) |

## Project structure

```
App.tsx              routing, app state, cart and checkout orchestration
database.ts          the data layer: every table read/write in one place
types.ts             domain types
components/          storefront screens (StoreFront, ProductDetails, Cart, Checkout, CustomerPortal…)
components/admin/    the 16 dashboard screens
lib/                 supabase client, pricing/offers, stock maths, auth helpers
locales/             English and Arabic copy
data/                governorate / centre / area dataset for delivery
db/schema/           the two files that create the database from scratch
db/migrations/       dated migrations applied after the initial schema
db/manual/           the step-by-step scripts used to apply changes to the live project
```

## Database

Postgres, with the business rules in the database rather than the browser.

**Tables** — `products`, `orders`, `customer_accounts`, `coupons`, `offers`, `reviews`, `sections`, `settings`, `promo_bar`, `decorations`, `admin_roles`, `activity_logs`, `admin_logs`, `users`.

**Functions** — orders and accounts are not written directly by the browser:

- `gp_place_order(customer, items, coupon)` rebuilds the whole order inside the database. Prices come from `products`, the best live offer is chosen there, the total is calculated there. The browser sends product ids and quantities, never a price, so a tampered cart cannot change what is charged. It also validates the Egyptian mobile format and ignores an out-of-range shipping fee.
- `gp_customer_signup` / `gp_customer_login` / `gp_customer_salt` handle accounts. The browser derives a PBKDF2-SHA256 hash (100,000 iterations, per-account salt) and the database compares it, so a password hash never travels back to the browser and a wrong password is indistinguishable from an unknown phone number.
- `gp_customer_my_orders`, `gp_customer_update_order`, `gp_customer_delete_order` are scoped by the account's tracking token.

All of them are `SECURITY DEFINER` with `set search_path = ''`.

**Row-level security** — products, settings, promo bar and offers are readable by anyone and writable only by an authenticated admin. `orders` and `customer_accounts` are readable only by an admin; customers reach their own orders through the functions above. The lockdown scripts are in `db/manual/` (`LOCK_IT_DOWN.sql`), and they explain what was exposed before them.

## Running it

```bash
npm install
cp .env.example .env.local     # then fill in your Supabase URL, anon key and admin emails
npm run dev                    # http://localhost:3000
npm run build                  # production build in dist/
```

### Setting up the database

Run these in the Supabase SQL editor, in order:

1. `db/schema/init-database.sql`
2. `db/schema/init-database-part2.sql`
3. `db/migrations/*.sql`, oldest first
4. `db/manual/step0` … `step7`, then `LOCK_IT_DOWN.sql`

`db/manual/README.md` explains what each step script changes. The step scripts exist because the project was already live when accounts, offers and order placement were added; on a fresh database, steps 1–2 plus the migrations are enough, and the manual scripts show how the schema was changed without losing data.

## Known limitations

These are the things I would fix next, in order:

1. **Stock lives in a JSON blob.** Shirt stock is stored per size and colour inside `settings.shirt_stocks` and decremented from the browser with a read-modify-write, while orders are transactional in Postgres. Under concurrent orders that loses updates. It should be a `product_variants` table with the decrement inside `gp_place_order`, the way order placement already works.
2. **No error boundary.** A failing canvas (WebGL unavailable) unmounts the whole app and leaves a blank page. One boundary around `<App />` would turn that into a message.
3. **Two sources of truth for availability.** The "sold out" badge reads the stock matrix while the "N pieces" badge reads the product row, so they can contradict each other.
4. **Not strict TypeScript.** `strict` is off and there are ~60 `any`s. Turning it on is the cheapest quality win in the repo.
5. **No tests.** The pricing and stock rules (offers, coupons, sale windows, size matrices) are pure functions in `lib/` and would be straightforward to cover.
6. **Tailwind is loaded twice.** `index.html` pulls the Tailwind CDN on top of the compiled stylesheet.

## Licence

No licence yet — all rights reserved by the author.
