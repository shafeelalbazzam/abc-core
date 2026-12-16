import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type, x-email-sync-secret, x-staff-id, x-staff-email',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export function getAdminClient() {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SECRET_KEY');
  if (!url || !key) throw new Error('Supabase server credentials are not configured.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function requireMailReviewer(req: Request) {
  const admin = getAdminClient();
  const authorization = req.headers.get('Authorization') || '';
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY');

  let staff = null;
  let authUserId: string | null = null;

  if (token && url && anonKey && token !== anonKey) {
    const authClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: { user } } = await authClient.auth.getUser(token);
    if (user) {
      authUserId = user.id;
      const { data } = await admin
        .from('team_members')
        .select('id, auth_user_id, name, email, role, department, status')
        .eq('auth_user_id', user.id)
        .maybeSingle();
      staff = data || null;
    }
  }

  // Fallback for direct team_members login when Supabase Auth is disabled
  if (!staff) {
    const staffId = req.headers.get('x-staff-id')?.trim();
    const staffEmail = req.headers.get('x-staff-email')?.trim().toLowerCase();
    if (staffId) {
      const { data } = await admin
        .from('team_members')
        .select('id, auth_user_id, name, email, role, department, status')
        .eq('id', staffId)
        .maybeSingle();
      staff = data || null;
    }
    if (!staff && staffEmail) {
      const { data } = await admin
        .from('team_members')
        .select('id, auth_user_id, name, email, role, department, status')
        .ilike('email', staffEmail)
        .maybeSingle();
      staff = data || null;
    }
    if (staff) {
      authUserId = staff.auth_user_id || null;
    }
  }

  if (!staff) return { staff: null, error: 'Sign in with an active staff account to review mail.' };
  if (String(staff.status || 'Active').toLowerCase() !== 'active') {
    return { staff: null, error: 'Your staff account is inactive.' };
  }

  const roleText = `${staff.role || ''} ${staff.department || ''}`.toLowerCase();
  const canReview = /admin|administrator|staff director|super admin|system administrator|facilities.*manager|operations manager|\bmanager\b|co.?ordinator|client relations|client support/.test(roleText)
    || String(staff.email || '').toLowerCase().startsWith('admin@');
  if (!canReview) return { staff: null, error: 'Mail review is limited to Admins, Facilities Managers, and Coordinators.' };
  return { staff: { ...staff, authUserId }, error: null };
}

export function getErrorMessage(error: unknown) {
  if (error && typeof error === 'object') {
    const err = error as Record<string, unknown>;
    const base = err.message ? String(err.message) : String(error || 'Unexpected error');
    const details = [
      err.executedCommand ? `cmd=${String(err.executedCommand)}` : '',
      err.serverResponseCode ? `code=${String(err.serverResponseCode)}` : '',
      err.responseText ? String(err.responseText) : '',
      err.authenticationFailed ? 'authenticationFailed=true' : '',
    ].filter(Boolean);
    if (details.length > 0) {
      return `${base} (${details.join(' | ')})`;
    }
    return base;
  }
  return String(error || 'Unexpected error');
}
