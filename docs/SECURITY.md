# Orbit CRM production security

## Applied safeguards

- Supabase Auth protects live sessions. The middleware rechecks the user for workspace and portal routes and fails closed if live credentials are missing. Legacy admin and customer endpoints return HTTP 410 in live mode.
- A paid checkout is required for all new workspace creation. The login form no longer offers a free sign-up, and the workspace API no longer creates workspaces or changes plans. The SQL migration `paymob-billing.sql` must also be applied: a browser can call Supabase RPC functions directly, bypassing Next.js routes.
- Supabase RLS scopes customers, deals and tasks to the workspace and customer identity. The billing migration removes direct execute permission from `create_orbit_workspace` and direct update permission on `crm_subscriptions.plan`. The service-only payment functions require `service_role`, validate the matching amount, currency, order, transaction and account email, and are idempotent.
- Paymob's transaction HMAC is checked before any payment is recorded. The payment callback uses the configured site URL for the invitation redirect, never an untrusted request host. Customers set their own password using a single-use Auth link; passwords are not emailed.
- Security headers deny framing, browser plug-ins and base-tag injection; HSTS, nosniff, strict referrer and device permission restrictions are applied. These CSP directives are a baseline, not a complete script policy. A stricter nonce-based CSP requires a separate compatibility rollout.
- Production dependencies are audited with `npm audit --omit=dev`. PostCSS is pinned through an override to avoid the older nested version bundled with Next.js.

## Deployment checks

1. Set `ORBIT_LIVE_MODE=true` in Vercel. Keep `SUPABASE_SERVICE_ROLE_KEY`, `PAYMOB_SECRET_KEY`, `PAYMOB_HMAC_SECRET` and any mail API key in server-only environment variables. Never use the `NEXT_PUBLIC_` prefix or commit these values. Set `ORBIT_SITE_URL` to the HTTPS production origin (without a path or trailing slash).
2. Apply `docs/paymob-billing.sql` after `docs/live-database.sql` in the same Supabase project. Check permissions with the query below. Review legacy workspaces: existing active subscriptions without `paid_until` remain active after the migration and should be handled deliberately.
3. Configure custom SMTP in Supabase Auth, use a verified sending domain with SPF, DKIM and DMARC, and test the invitation and password-reset messages to an external inbox. Configure `RESEND_API_KEY` and `ORBIT_NOTIFICATION_FROM` if contact-change email alerts are required. Check failed email deliveries and retry them; the in-app audit trail is still recorded.
4. Configure the Paymob merchant account and callbacks, then test success, failure, refund, repeated callback, amount mismatch, and invitation delivery in test mode. Only after an end-to-end test set `ORBIT_BILLING_ENABLED=true` with matching live keys. Do not use the return URL as proof of payment.
5. Enable MFA on the GitHub, Vercel and Supabase administrator accounts. Rotate any password or secret previously shared in a message or screenshot, update inaccessible recovery email addresses and store recovery codes securely. For production abuse protection, add Turnstile or an edge rate limiter and test against repeated sign-in and checkout attempts. Supabase Auth has its own configurable limits; do not assume these cover all app endpoints.
6. Test two workspaces and two customer accounts. Attempt direct API and Supabase queries across tenants, expired subscriptions, direct `create_orbit_workspace` and plan updates. Set up database backups and review the restore procedure, audit logs and Paymob reconciliation alerts before onboarding customers.

```sql
select to_regclass('public.orbit_checkout_orders') as checkout_table,
  has_function_privilege('authenticated','public.create_orbit_workspace(text)','EXECUTE') as can_create_workspace,
  has_column_privilege('authenticated','public.crm_subscriptions','plan','UPDATE') as can_change_plan,
  has_function_privilege('authenticated','public.orbit_activate_purchase(uuid,uuid)','EXECUTE') as can_activate;
-- checkout_table must exist; all three booleans must be false.
```

## Current launch gate

Paymob checkout stays disabled until the payment credentials, verified SMTP and end-to-end test are completed. Applying the database migration alone intentionally closes new free workspace creation. Existing active workspaces remain available. A successful build and audit do not replace a tenant-isolation or payment test against the deployed production environment.
