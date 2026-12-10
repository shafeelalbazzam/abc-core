export function showAppToast(message, type = 'warning') {
  if (typeof window === 'undefined') return;

  const detail = typeof message === 'object' && message !== null
    ? message
    : { title: 'Notice', message: String(message), type };

  window.dispatchEvent(new CustomEvent('abc:app-toast', { detail }));
}
