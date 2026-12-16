import { getProfileAvatar } from '../utils/defaultAvatar';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabaseClient';

const ADMIN_ROLES = new Set(['admin', 'administrator', 'staff director', 'super admin', 'system administrator']);

export function mapStaffAuthProfile(member) {
  const role = String(member?.role || '').toLowerCase().trim();
  const department = String(member?.department || '').toLowerCase().trim();
  const email = String(member?.email || '').toLowerCase().trim();
  const isAdmin = ADMIN_ROLES.has(role) || department === 'admin' || email.startsWith('admin@');
  const isIT = !isAdmin && (
    department === 'it' || department === 'it department' || department.startsWith('it') ||
    role === 'it' || role.includes('it support') || role.includes('software engineer') ||
    role.includes('it admin') || role.includes('helpdesk') || role === 'it_support' ||
    email.startsWith('support@') || email.startsWith('helpdesk@')
  );

  return {
    id: member.id,
    name: member.name || email,
    email,
    role: isAdmin ? 'admin' : isIT ? 'it_support' : 'employee',
    roleTitle: member.role || 'Staff Member',
    department: member.department || '',
    phone: member.phone || '',
    avatar: getProfileAvatar(member.avatar),
    badgeColor: isAdmin
      ? 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-300 dark:border-purple-800'
      : isIT
        ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-300 dark:border-blue-800'
        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700',
  };
}

export async function authenticateStaffMember(email, password) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPassword = String(password || '');

  if (!cleanEmail || !cleanPassword) {
    return { profile: null, error: 'Please enter both your email address and password.' };
  }

  let members = [];
  if (isSupabaseConfigured()) {
    const client = getSupabaseClient();
    if (client) {
      try {
        const { data, error } = await client
          .from('team_members')
          .select('id, name, email, password, role, department, status, phone, avatar')
          .ilike('email', cleanEmail);
        if (!error && Array.isArray(data)) {
          members = data;
        }
      } catch {
        // Fallback to localStorage cache below
      }
    }
  }

  if (members.length === 0 && typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem('abc_team_members');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          members = parsed.filter(
            (m) => String(m?.email || '').trim().toLowerCase() === cleanEmail
          );
        }
      }
    } catch { }
  }

  const matched = members.find(
    (m) =>
      String(m?.email || '').trim().toLowerCase() === cleanEmail &&
      String(m?.password ?? '') === cleanPassword
  );

  if (!matched) {
    return { profile: null, error: 'Invalid email address or password. Please check your credentials.' };
  }

  if (String(matched.status || 'Active').trim().toLowerCase() !== 'active') {
    return { profile: null, error: 'This staff account is inactive. Contact your administrator.' };
  }

  return { profile: mapStaffAuthProfile(matched), error: null };
}
