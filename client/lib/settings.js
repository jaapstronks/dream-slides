import { api } from './api.js';

let cachedApp = null;
let cachedAppAt = 0;
let cachedMe = null;
let cachedMeAt = 0;

export function invalidateSettingsCache() {
  cachedApp = null;
  cachedAppAt = 0;
  cachedMe = null;
  cachedMeAt = 0;
}

export async function fetchAppSettings({ maxAgeMs = 60_000 } = {}) {
  const now = Date.now();
  if (cachedApp && now - cachedAppAt < maxAgeMs) return cachedApp;
  const resp = await api('/api/settings/app');
  const s = resp?.settings && typeof resp.settings === 'object' ? resp.settings : {};
  cachedApp = s;
  cachedAppAt = now;
  return s;
}

export async function updateAppSettings(next) {
  const resp = await api('/api/settings/app', {
    method: 'PUT',
    body: JSON.stringify(next || {}),
  });
  const s = resp?.settings && typeof resp.settings === 'object' ? resp.settings : {};
  cachedApp = s;
  cachedAppAt = Date.now();
  return s;
}

export async function fetchMySettings({ maxAgeMs = 60_000 } = {}) {
  const now = Date.now();
  if (cachedMe && now - cachedMeAt < maxAgeMs) return cachedMe;
  const resp = await api('/api/settings/me');
  const s = resp?.settings && typeof resp.settings === 'object' ? resp.settings : {};
  cachedMe = s;
  cachedMeAt = now;
  return s;
}

export async function updateMySettings(next) {
  const resp = await api('/api/settings/me', {
    method: 'PUT',
    body: JSON.stringify(next || {}),
  });
  const s = resp?.settings && typeof resp.settings === 'object' ? resp.settings : {};
  cachedMe = s;
  cachedMeAt = Date.now();
  return s;
}









