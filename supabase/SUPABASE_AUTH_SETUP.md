# Supabase Auth setup for staff

The console now authenticates with Supabase Auth email/password sessions. After login, it loads the staff profile whose `team_members.auth_user_id` matches the Auth user ID. An Auth account without an active linked staff record is denied.

## Before running the migration

1. Open the Supabase project used by this app and check that Email/password authentication is enabled under **Authentication → Sign In / Providers**. Supabase enables email/password by default on hosted projects, but verify the setting.
2. Turn off public sign-ups under **Authentication → Settings** (the setting is called **Allow new users to sign up**). Admins should provision staff accounts.
3. Create an Auth user for each active staff member in **Authentication → Users → Add user → Create new user**, then link it to the matching staff profile by email as described below.
4. Use the SQL Editor to check that every active staff email exists in Auth:

   ```sql
   SELECT tm.email
   FROM public.team_members AS tm
   LEFT JOIN auth.users AS au
     ON lower(trim(au.email)) = lower(trim(tm.email))
   WHERE lower(trim(coalesce(tm.status, 'active'))) = 'active'
     AND au.id IS NULL
   ORDER BY tm.email;
   ```

   The query must return no rows before migration. Add any missing Auth users first. This is needed because the migration removes the old plaintext `team_members.password` column after linking active staff.

## Apply the migration

The Supabase CLI is not installed in this workspace, so apply this file through **Supabase Dashboard → SQL Editor → New query**:

1. Open [`migrations/20261212090000_supabase_auth_staff.sql`](migrations/20261212090000_supabase_auth_staff.sql) in the project.
2. Copy the complete SQL into the Dashboard SQL Editor and run it.
3. Confirm it finishes successfully. If it reports that active users need Auth accounts, run the check above, create the missing users, and rerun the migration.

The migration links staff profiles to matching Auth IDs, removes the plaintext password column, replaces public staff-table policies with authenticated staff read and admin-only write policies, and denies anonymous access to the staff table. Back up the database before applying it. Do not run it until all active staff Auth users have been created.

## Sign in and verify

1. Confirm the app is configured with the same Supabase project URL and publishable/anon key. Keep secret/service-role keys out of the browser and `VITE_*` variables.
2. Open the app and sign in with an invited staff email and its Supabase Auth password.
3. Confirm the expected dashboard and role permissions appear. Try an inactive staff account; it should be denied.

Never ask a user to send their password or Auth secret in chat.

New Staff Directory entries do not automatically create Supabase Auth accounts. Create/invite the Auth user in the Dashboard; after applying the migration, link it by matching email and rerun the backfill statement if needed, or set `auth_user_id` to that user's Auth ID from a trusted SQL Editor session. Never ask a user to send their password or Auth secret in chat.

## References

- [Supabase users and Dashboard invitations](https://supabase.com/docs/guides/auth/users)
- [Supabase password-based authentication](https://supabase.com/docs/guides/auth/passwords)
- [Supabase Auth configuration](https://supabase.com/docs/guides/auth/general-configuration)
