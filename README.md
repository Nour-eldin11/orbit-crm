# Orbit CRM

Frontend-only CRM built with Next.js App Router, TypeScript, Tailwind CSS 4 and Lucide icons.

## Run locally

```sh
npm install
npm run dev
```

Create `.env.local` from `.env.example` and choose a unique admin email, a long password, and a random session secret (at least 32 characters). Generate a secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Do not commit `.env.local`. Open http://localhost:3000.

## Routes

- `/`: responsive login form
- `/login/`: validated demo sign-in
- `/dashboard/`: overview and charts
- `/customers/`: searchable, sortable customer table
- `/customers/[id]/`: statically generated customer details
- `/deals/`: draggable sales pipeline
- `/tasks/`: task list and filters
- `/settings/`: profile and preferences
- `/reports/`: additional charts
- `/calendar/`: task and deal calendar

The dedicated admin credentials are checked by a server route in preview mode. To enable the database-backed SaaS, follow the [live backend rollout](docs/GO-LIVE.md). Live mode uses Supabase Auth and tenant-scoped policies; mock records stay separate.

## Features

Responsive navigation, summary cards, monthly revenue chart toggle, additional pipeline and closing charts, recent activities, persistent local tasks, create-deal and task dialogs, CSV export, notification panel, and browser-data reset. The command palette and global search open from the header or with Ctrl/⌘ K. An onboarding tour opens on first use and can be replayed from the sidebar.

Mock seed data lives in `lib/data.ts`. New deals and tasks persist in localStorage. Summary revenue, historical trends, customer totals and pipeline distribution are illustrative fixtures, not live aggregates. Protected routes redirect to login without a valid admin session. Signing out clears the cookie.

## Customers and pipeline

The Customers section includes 12 mock records with permanent display IDs, combined search/status/industry filtering, name/company/status sorting, pagination, and detail views with company data, activity history, associated deals, and editable browser-persisted notes. The Deals section provides Lead, Contacted, Proposal, Negotiation, Won and Lost columns. Cards show customer, value and closing date; drag and drop or a stage selector moves a deal and persists the change. Value and closing-date filters narrow the board. Tasks can be filtered by status, priority, due date and search. Customer links open the corresponding details. Existing local deals are retained, and legacy Qualified deals migrate to Contacted. Customer and active-deal counts and pipeline values reflect the current data; historical revenue remains illustrative.

## Calendar and preferences

The calendar shows task due dates and deal closing dates with a selected-day agenda. Settings persist the profile, notification preferences, light/dark/system theme, four accent colors and English/Arabic interface preference in the browser. Arabic uses right-to-left layout and translated primary navigation and feature labels; mock record content remains in English. All data stays in this browser. This is a frontend demonstration with no backend.

## Screenshot

![Responsive login screen](docs/screenshots/login-desktop.jpg)

The owner-only preview is available at [Orbit CRM](https://orbit-crm-workspace-a9n.ahmedsamir83.chatgpt.site).

## Component architecture

- `app/` contains independent App Router pages and the static customer detail route.
- `components/dashboard-shell.tsx` checks the simulated browser session before mounting the workspace.
- `components/workspace.tsx` coordinates page state and shared chrome; feature views live in dedicated components such as `customer-views.tsx`, `deals-board.tsx`, `tasks-view.tsx`, `settings-view.tsx`, and `bonus-features.tsx`.
- `components/ui/index.tsx` exports reusable buttons, inputs, cards, tables, badges, modal, dropdown, search bar, pagination, empty state and loading skeleton.
- `lib/` holds typed mock customers, deals, tasks and preferences.
- `app/globals.css` defines the visual system and motion; Tailwind utility classes are also used in shared components. Motion respects `prefers-reduced-motion`.

## Deployment

The application uses Next.js server routes and middleware for admin login. In Vercel Project Settings → Environment Variables, set `ORBIT_ADMIN_EMAIL`, `ORBIT_ADMIN_PASSWORD`, and `ORBIT_SESSION_SECRET` for Production, then redeploy. Use the Next.js preset and default build/output settings; do not set an `out` directory. The sample customer records and client-side state remain demo data, not a multi-user backend. Anyone with access to the source can see the mock data bundled in the client; do not use real customer information. Customer IDs are read-only in the interface, not database-enforced identifiers.

## Verification

Run `npm run typecheck` and `npm run build`. The build generates all core routes, the bonus routes, and twelve customer detail pages. Check desktop, tablet and phone widths in a browser.


### Contact edits and customer notifications

Customer names, IDs, company details and notes are read-only. The admin detail view offers edits for email and phone only, backed by a server route that checks the signed admin session, validates the two allowed fields and calls an atomic database function. Every changed field records its previous and new value, the administrator email and a server timestamp. The detail page displays the audit trail. A signed-in customer with a confirmed email linked to the record can view the same history at `/account/changes/`; the link appears on the admin login page. Email notifications go to the previous email address when the address changes, or the current address for a phone edit. This prevents a mistyped new email from receiving the old account's history. The server records whether the email provider accepted the notification.

To activate shared edits and notifications: run [`docs/customer-contact-audit.sql`](docs/customer-contact-audit.sql) in a Supabase project. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, and `ORBIT_NOTIFICATION_FROM` in the Vercel project and redeploy. Verify the sender domain in Resend first. The service role key and email API key belong in server-only environment variables; never prefix them with `NEXT_PUBLIC_`. Existing sample contacts use `.example` addresses and cannot receive real email. A real customer must confirm an account with the email currently on their contact record; the app then links that immutable account identity for future changes. Until the database is configured, the detail view stays read-only and explains why; it does not pretend to send customer notifications.

## Temporary demo customer accounts

Open `/demo/login/`, select an email and enter its matching temporary password. The customer view at `/demo/customer/` shows only that customer's mock profile, deals, activities and a clearly labelled example notification. These accounts are public demonstration fixtures with `.example` email addresses. They are separate from real customer accounts, Supabase data and actual email delivery. Remove this demo flow before using real customer data.

| Customer | Email | Temporary password |
| --- | --- | --- |
| Olivia Rhye | olivia@acme.example | OrbitDemo!0001 |
| Phoenix Baker | phoenix@layers.example | OrbitDemo!0002 |
| Lana Steiner | lana@sisyphus.example | OrbitDemo!0003 |
| Demi Wilkinson | demi@catalog.example | OrbitDemo!0004 |
| Drew Cano | drew@circooles.example | OrbitDemo!0005 |
| Natali Craig | natali@hourglass.example | OrbitDemo!0006 |
| Orlando Diggs | orlando@commandr.example | OrbitDemo!0007 |
| Andi Lane | andi@quotient.example | OrbitDemo!0008 |
| Kate Morrison | kate@capsule.example | OrbitDemo!0009 |
| Koray Okumus | koray@spherule.example | OrbitDemo!0010 |
| Eva Bond | eva@cloudwatch.example | OrbitDemo!0011 |
| Alec Whitten | alec@northstar.example | OrbitDemo!0012 |

## Database-backed SaaS

The original pages above document preview mode (`ORBIT_LIVE_MODE=false`). The new live mode is a separate, empty workspace with persistent customers, deals, tasks, activities, notes, customer invitations, contact audit, in-app notifications and plan selection. Customer IDs are generated and protected by the database. For setup, required environment variables and acceptance checks, see [docs/GO-LIVE.md](docs/GO-LIVE.md). Do not enable live mode until the migration and email confirmation settings have been configured.
