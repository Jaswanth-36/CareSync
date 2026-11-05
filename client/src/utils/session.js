// Login state, kept per browser TAB.
//
// Why: with plain localStorage, two tabs (e.g. two test accounts, or an old tab left open) overwrite each
// other's token. One tab then shows account A while sending account B's token, or loses its token when the
// other tab logs out ("Not authorized, no token"). Each tab now keeps its own copy in sessionStorage, and
// localStorage only remembers the most recent login so a new tab / the installed app opens signed in.
const read = (store, k) => {
  try { return store.getItem(k); } catch { return null; }
};
const write = (store, k, v) => {
  try { store.setItem(k, v); } catch { /* storage full / blocked */ }
};
const drop = (store, k) => {
  try { store.removeItem(k); } catch { /* ignore */ }
};

export const getToken = () => read(sessionStorage, 'cs_token') || read(localStorage, 'cs_token');

export const getUser = () => {
  try {
    const raw = read(sessionStorage, 'cs_user') || read(localStorage, 'cs_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const saveSession = (token, user) => {
  if (token) {
    write(sessionStorage, 'cs_token', token);
    write(localStorage, 'cs_token', token);
  }
  if (user) {
    const json = JSON.stringify(user);
    write(sessionStorage, 'cs_user', json);
    write(localStorage, 'cs_user', json);
  }
};

export const clearSession = () => {
  const mine = read(sessionStorage, 'cs_token');
  drop(sessionStorage, 'cs_token');
  drop(sessionStorage, 'cs_user');
  // Only wipe the shared copy if it still belongs to this tab (another tab may be signed in as someone else).
  if (!mine || read(localStorage, 'cs_token') === mine) {
    drop(localStorage, 'cs_token');
    drop(localStorage, 'cs_user');
  }
};
