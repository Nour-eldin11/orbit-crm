# Orbit CRM backend rollout

The existing dashboard and 12 fictional customer accounts remain a **preview** while `ORBIT_LIVE_MODE` is `false`. Live mode starts with an empty workspace and saves data in Supabase Postgres. Do not import the fictional `.example` customers as real accounts.

## 1. Create Supabase project

Create a Supabase project. In SQL Editor run [`live-database.sql`](./live-database.sql) **once on a new project**. It creates tenant-scoped tables, Row Level Security policies, server-side customer IDs, audit triggers and subscription records. Do not run it against a populated production database without reviewing the migration.

In Supabase Auth, enable email confirmation and configure Site URL and redirect allow list for:

- `https://YOUR-VERCEL-DOMAIN/auth/callback/`
- `https://YOUR-VERCEL-DOMAIN/auth/finish/`
- `http://localhost:3000/auth/callback/` (local development)
- `http://localhost:3000/auth/finish/` (local development)

The default email templates work with `/auth/finish/`, which accepts the URL fragment from Supabase email verification and stores the session in cookies. The server callback also supports token hashes for a future customized email template. The application supplies the `next=workspace` or `next=portal` redirect. Use your production domain as the Site URL; add localhost to the redirect allow list for development.

Enable an SMTP sender for invitations and confirmations. Supabase's test mail service is not a production mail service.
Until custom SMTP is configured, Supabase can send mail only to addresses authorized for the project's organization; test the owner account with its accessible project email first. Do not invite outside customers or promise email alerts before SMTP and the separate notification sender are working.

## 2. Configure Vercel

Under Project Settings → Environment Variables, add the values listed in [`.env.example`](../.env.example) to Production (and separate Development values locally). The service role/secret key and Resend API key must **never** have a `NEXT_PUBLIC_` prefix or be exposed to browser code. Keep `ORBIT_LIVE_MODE=false` at first. Redeploy after adding or changing variables.

`SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are required for authentication. `SUPABASE_SERVICE_ROLE_KEY` is required for invitations and email delivery status. For email change alerts, add `RESEND_API_KEY` and a verified `ORBIT_NOTIFICATION_FROM` sender.

## 3. Activate

After the SQL migration and Auth email configuration succeed, set `ORBIT_LIVE_MODE=true` and redeploy. Open `/login/`, create an account using a real email, confirm it, then sign in. You will be prompted to create an empty workspace. The creator is the owner. Add a customer, deal and task; refresh the page to verify they persist. Choose a plan in Settings; this stores a selection without charging anyone.

Invite a customer from their detail page. The invitation is addressed to the email on their record. The recipient opens the email, follows the confirmation link, sets a password in **Your profile**, and uses `/portal/`. They see only their own customer, deals, activity and notifications. Team members can be invited from Settings by the owner.

## 4. Acceptance checks

1. Create two workspaces with two unrelated user accounts. Each must see only its own customers, deals and tasks.
2. Invite a customer to workspace A. Their `/portal/` must show only their own records. `/workspace/` must not disclose admin data.
3. Edit the customer's email or phone. The permanent customer ID and other identity fields must not change. The old/new value, actor and timestamp must appear in the customer detail audit and in the customer's portal notifications. With Resend configured and a real email, confirm the email arrives at the previous address.
4. Refresh after every mutation and sign in from another browser. Data must remain shared and persistent.
5. Test the mobile layout, Arabic/English switch, deal filtering and value/date sorting.

## Scope

Live mode covers sign up/sign in, workspaces, admin/member invitations, customers, deals, tasks, activities, notes, customer portal, change audit, notifications and plan selection. The original mock pages and demo login remain isolated and can still be used when live mode is off. Billing and payments are intentionally not connected.
