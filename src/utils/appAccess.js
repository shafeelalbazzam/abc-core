const normalizeRoleText = (value) => String(value || '')
  .toLowerCase()
  .replace(/[\s_-]+/g, ' ')
  .trim();

export function getAppAccessRole(user) {
  const role = normalizeRoleText(user?.role);
  const title = [user?.roleTitle, user?.title].map(normalizeRoleText).filter(Boolean).join(' ');
  const department = normalizeRoleText(user?.department);
  const identity = `${title} ${role}`.trim();
  const email = normalizeRoleText(user?.email);

  if (
    role === 'admin' ||
    /\b(admin|administrator|super admin|system administrator|staff director|group creator|owner)\b/.test(identity) ||
    email.startsWith('admin@')
  ) return 'ADMIN';

  if (role === 'cms editor' || role === 'cms_editor') return 'CMS_EDITOR';

  // Match facilities titles before the legacy `it_support` role bucket. Older
  // logins incorrectly classified site engineers as IT support.
  if (/facilities?.*manager|operations manager|\bmanager\b/.test(identity)) return 'FACILITIES_MANAGER';
  if (/co.?ordinator|client relations|client support/.test(identity)) return 'COORDINATOR';
  if (/site engineer|supervisor/.test(identity)) return 'ENGINEER';
  if (/technician|coworker|field tech/.test(identity)) return 'TECHNICIAN';

  const isItDepartment = /^(it|it department)(\b|$)/.test(department);
  const isItRole = role === 'it support' || role === 'it_support' || /^(it|it support|it admin)(\b|$)/.test(title);
  if (isItDepartment || isItRole) return 'IT';

  return 'EMPLOYEE';
}

const APP_ROLE_TABS = {
  ADMIN: ['dashboard', 'tickets', 'portal', 'facilities', 'cms', 'team', 'settings'],
  IT: ['dashboard', 'tickets', 'cms', 'settings'],
  FACILITIES_MANAGER: ['dashboard', 'tickets', 'facilities'],
  COORDINATOR: ['dashboard', 'tickets', 'facilities'],
  ENGINEER: ['dashboard', 'tickets', 'facilities'],
  TECHNICIAN: ['dashboard', 'tickets', 'facilities'],
  CMS_EDITOR: ['cms'],
  EMPLOYEE: ['portal', 'tickets'],
};

export function getAllowedAppTabs(user) {
  return APP_ROLE_TABS[getAppAccessRole(user)] || APP_ROLE_TABS.EMPLOYEE;
}

export function canAccessAppTab(user, tab) {
  return getAllowedAppTabs(user).includes(tab);
}

export function getDefaultAppTab(user) {
  const role = getAppAccessRole(user);
  if (role === 'EMPLOYEE') return 'portal';
  if (role === 'CMS_EDITOR') return 'cms';
  return 'dashboard';
}
