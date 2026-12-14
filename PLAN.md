# Construction Site Manager — Product Plan

Owner-run construction company: 100+ clients, 100+ buildings, ~500 people
(owner/admin, site engineers, labour, building owners). Language: English.

## 1. Problems we are solving

1. Forgetting which owner has paid and which has not.
2. Forgetting to ask for money at agreed construction **stages** (e.g. "after slab").
3. Forgetting which labour team is working at which site.
4. No site-wise money flow — every expense (even ₹10 tea) must go to its site.
5. Too many WhatsApp groups for owners and labour.
6. Daily photo updates to owners are scattered in WhatsApp.

## 2. Who uses it

| Role | What they do | Sees |
|---|---|---|
| **Admin (company owner)** | Everything | All sites, all money |
| **Site engineer** | Daily updates, expenses, attendance, material entries | Only assigned sites |
| **Accountant** (optional) | Payments, vendor bills, reports | All money, no deletes |
| **Building owner (client)** | Views progress, payments, approves extra work | Only their own site; never company costs |
| **Labour** | No login. Engineer marks attendance for them | — |

## 3. Features

Baseline features follow what common Indian construction apps (Onsite,
Powerplay, etc.) offer. We build our own version — we do not copy their
code, name or design. Items marked **[extra]** are things those apps are
weak at or that solve this company's specific pain.

### 3.1 Sites & clients
- Site: name, address, owner, agreement value, start / expected end date,
  assigned engineer(s), current labour team(s), status.
- Client (owner) profile with phone, agreement copy (PDF/photo).
- Site dashboard: received vs spent vs agreement value = profit/loss.

### 3.2 Client payments **[extra: stage-based]**
- Payment schedule from the agreement, by **stage** (Advance, Foundation,
  Plinth, Slab 1, Slab 2, Brickwork, Plastering, Flooring, Handover…),
  each with % or fixed amount.
- When the engineer marks a stage complete → payment becomes **Due** →
  admin gets a reminder; optional WhatsApp/SMS reminder to the owner.
- Record payments received (cash / UPI / bank / cheque), part payments,
  auto receipt (PDF) to owner.
- "Who owes me money" screen across all sites; overdue list.

### 3.3 Extra work / change orders **[extra]**
- Owner asks for extra work → engineer logs it with amount → owner
  approves on their page → added to owner's bill automatically.

### 3.4 Site expenses & petty cash
- 10-second entry: site, amount, category, optional bill photo, note.
- Categories: Labour, Cement, Steel, Sand, Aggregate, Bricks/Blocks,
  Electrical, Plumbing, Transport, Machinery rent, Tea & food, Misc.
- Petty cash wallet per engineer: given → spent (entries) → balance.
- Budget per site with warning at 80% / 100%.

### 3.5 Labour
- Labour teams (maistry + workers), wage rate per worker type.
- Assign team ↔ site with dates (history of who worked where).
- Daily attendance by engineer (present / half day / absent / overtime).
- Advances; weekly settlement = wages earned − advances = payable.

### 3.6 Materials & vendors
- Material request (engineer) → purchase (admin) → received at site.
- Vendor list, purchase bills, payments, **vendor dues (credit)**.
- Transfer material between sites; split a bulk purchase across sites.
- Simple stock per site.

### 3.7 Daily progress (DPR) & owner page
- Engineer uploads photos + note + stage progress daily.
- **[extra]** Each owner gets a private page/login: photo timeline,
  stages done, payments made, amount due, extra work to approve.

### 3.8 Tasks & issues
- Tasks per site with assignee and due date; issues/snags with photos.

### 3.9 Reports
- Site P&L, expense by category, labour cost, material cost,
  receivables, vendor payables, engineer petty cash.
- Export to Excel / PDF.

### 3.10 Notifications
- Payment due / overdue, budget crossed, petty cash low,
  no DPR uploaded today, extra work awaiting approval.

## 4. Data safety (we must never lose data)

**Principle: you own the accounts, you own the data, you always have your
own copy.**

### 4.1 Three copies of data
1. **Live database** — managed PostgreSQL in India (Mumbai region),
   replicated by the provider.
2. **Automatic backups** — provider daily backups + point-in-time
   recovery, plus our own nightly full backup (database dump + photos) to a
   **separate** storage provider, kept 90 days.
3. **Owner's own copy** — weekly Excel export of all data automatically
   sent to the owner's Google Drive / email.

### 4.2 Inside the app
- **No hard deletes.** Deleted records go to a recycle bin and can be
  restored.
- **Audit log** on every table: who changed what, old value, new value, when.
- **Money entries are never edited silently** — corrections are recorded
  with history; only Admin can delete.
- **Offline-safe entry** — entries made without internet are saved on the
  phone and synced later; each entry gets a unique ID on the phone so
  retries never create duplicates.
- Role-based access enforced **in the database** (row-level security),
  not only in the screens.

### 4.3 Accounts & operations
- All cloud accounts in the **company owner's name and email**; passwords
  kept by the owner.
- Two-step login (OTP) for admin accounts.
- Hosting bill on auto-pay with email alerts.
- Monthly **restore test**: actually restore a backup to check it works.
- Code kept in a private Git repository (company-owned) so any developer
  can continue the work.

## 5. Technology (proposed)

| Part | Choice | Why |
|---|---|---|
| App | Next.js web app, installable on phone (PWA) | Works on any phone, no Play Store needed, one codebase |
| Database | PostgreSQL via Supabase (Mumbai region) | Reliable, backups, row-level security, standard SQL — can move to any Postgres host |
| Login | Phone OTP / email | Engineers and owners log in with phone number |
| Photos & bills | Supabase Storage (S3-compatible) | Cheap, compressed images |
| Hosting | Vercel (or similar) | Simple, auto-deploys |
| Local development | Supabase CLI on Docker | Build and test fully on this PC before any account is needed |

Estimated running cost at this size: roughly ₹1,500–₹5,000/month
(not per user).

## 6. Build phases

| Phase | Contents |
|---|---|
| **1 — Money first** | Login & roles, sites, clients, stage-based payment schedule & reminders, payments received, site expenses, site P&L, audit log, recycle bin, backups |
| **2 — People & progress** | Labour teams, attendance, advances, settlements, daily photo updates, owner page, extra-work approvals |
| **3 — Materials** | Material requests, purchases, vendors & dues, transfers, stock, petty cash wallets, budgets |
| **4 — Automation & reports** | WhatsApp/SMS reminders, scheduled Excel exports, full reports, offline sync polish |

## 7. Risks to watch

- Engineers not entering data → keep entry fast, allow no-bill entries.
- Poor site internet → offline entry.
- Cash without bills → photo of material / voice note.
- Verbal extra work never billed → change-order flow.
- Bulk materials shared across sites → split / transfer.
- Disputes with owners → receipts, dated photos, approvals as proof.
- Developer or provider leaving → accounts in owner's name, data export, standard Postgres.
