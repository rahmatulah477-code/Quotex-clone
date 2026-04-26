'use client';

// Tiny client-side helper around the API. Always sends JWT from localStorage.

const BASE = '/api';

function getToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('qx_token');
}
export function setToken(t) { if (t) localStorage.setItem('qx_token', t); else localStorage.removeItem('qx_token'); }
export function getStoredUser() {
  if (typeof window === 'undefined') return null;
  try { return JSON.parse(localStorage.getItem('qx_user') || 'null'); } catch { return null; }
}
export function setStoredUser(u) {
  if (u) localStorage.setItem('qx_user', JSON.stringify(u));
  else localStorage.removeItem('qx_user');
}

async function request(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(BASE + path, { ...opts, headers, cache: 'no-store' });
  let data;
  try { data = await res.json(); } catch { data = null; }
  if (!res.ok) throw new Error((data && data.error) || `HTTP ${res.status}`);
  return data;
}

export const api = {
  login: (email, password) => request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  signup: (email, password, name) => request('/auth/signup', { method: 'POST', body: JSON.stringify({ email, password, name }) }),
  me: () => request('/auth/me'),
  switchAccount: (account) => request('/auth/switch', { method: 'POST', body: JSON.stringify({ account }) }),
  resetDemo: () => request('/auth/reset-demo', { method: 'POST' }),
  assets: () => request('/assets'),
  price: (sym) => request(`/price/${sym}`),
  candles: (sym, interval = 5) => request(`/candles/${sym}?interval=${interval}`),
  placeTrade: (payload) => request('/trades', { method: 'POST', body: JSON.stringify(payload) }),
  myTrades: (status = 'all') => request(`/trades?status=${status}`),
  // admin
  adminUsers: () => request('/admin/users'),
  adminTrades: (status = 'open') => request(`/admin/trades?status=${status}`),
  forceTrade: (id, outcome) => request(`/admin/trades/${id}/force`, { method: 'POST', body: JSON.stringify({ outcome }) }),
  getSettings: () => request('/admin/settings'),
  setSettings: (body) => request('/admin/settings', { method: 'PUT', body: JSON.stringify(body) }),
  adminStats: () => request('/admin/stats'),
  adminBalance: (id, account, delta) => request(`/admin/users/${id}/balance`, { method: 'POST', body: JSON.stringify({ account, delta }) }),
};
