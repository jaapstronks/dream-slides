import path from 'node:path';
import { safeSlug } from '../utils/slug.js';
import { readJsonIfExists, writeJsonAtomic } from './io.js';
import { dataDir } from '../config/storage-paths.js';

function settingsPath(repoRoot) {
  return path.join(dataDir(repoRoot), 'settings.json');
}

function userSettingsDir(repoRoot) {
  return path.join(dataDir(repoRoot), 'user-settings');
}

function safeEmailSlug(email) {
  const e = String(email || '').trim().toLowerCase();
  if (!e) return 'anonymous';
  // Preserve some uniqueness beyond the local part by mapping separators first.
  const mapped = e
    .replaceAll('@', ' at ')
    .replaceAll('.', ' dot ')
    .replaceAll('+', ' plus ');
  return safeSlug(mapped);
}

function userSettingsPath(repoRoot, email) {
  return path.join(
    userSettingsDir(repoRoot),
    `${safeEmailSlug(email)}.json`
  );
}

export function normalizeSupportedLang(v) {
  // NOTE: Foundation: keep language codes conservative for now (matches existing client i18n).
  return v === 'nl' || v === 'en-GB' ? v : null;
}

export function normalizeUiLocale(v) {
  const s = String(v || '').trim();
  if (!s) return null;
  // Safe-ish subset of BCP-47 tags, stored lowercase.
  if (!/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(s)) return null;
  return s.toLowerCase();
}

export function normalizeSupportedLangList(arr) {
  const out = [];
  for (const v of Array.isArray(arr) ? arr : []) {
    const l = normalizeSupportedLang(v);
    if (!l) continue;
    if (!out.includes(l)) out.push(l);
  }
  return out;
}

export function defaultAppSettings() {
  return {
    supportedSlideLangs: ['nl', 'en-GB'],
    webhooks: {
      presentationMovedToWorkspaceUrl: '',
      presentationPublishedUrl: '',
    },
  };
}

function normalizeWebhookUrl(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  if (s.length > 2048) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.toString();
  } catch {
    return '';
  }
}

export async function readAppSettings(repoRoot) {
  const raw = await readJsonIfExists(settingsPath(repoRoot));
  const obj = raw && typeof raw === 'object' ? raw : {};
  const defaults = defaultAppSettings();
  const supportedSlideLangs =
    normalizeSupportedLangList(obj.supportedSlideLangs) ||
    [];
  const wh = obj?.webhooks && typeof obj.webhooks === 'object' ? obj.webhooks : {};
  const webhooks = {
    presentationMovedToWorkspaceUrl: normalizeWebhookUrl(
      wh?.presentationMovedToWorkspaceUrl
    ),
    presentationPublishedUrl: normalizeWebhookUrl(wh?.presentationPublishedUrl),
  };
  return {
    ...defaults,
    supportedSlideLangs: supportedSlideLangs.length
      ? supportedSlideLangs
      : defaults.supportedSlideLangs,
    webhooks,
  };
}

export async function writeAppSettings(repoRoot, next) {
  const prev = await readAppSettings(repoRoot);
  const supportedSlideLangs = normalizeSupportedLangList(
    next?.supportedSlideLangs
  );
  const nextWh =
    next?.webhooks && typeof next.webhooks === 'object' ? next.webhooks : null;
  const webhooks = nextWh
    ? {
        presentationMovedToWorkspaceUrl: normalizeWebhookUrl(
          nextWh?.presentationMovedToWorkspaceUrl
        ),
        presentationPublishedUrl: normalizeWebhookUrl(
          nextWh?.presentationPublishedUrl
        ),
      }
    : null;
  const merged = {
    ...prev,
    ...(supportedSlideLangs.length
      ? { supportedSlideLangs }
      : null),
    ...(webhooks ? { webhooks } : null),
  };
  await writeJsonAtomic(settingsPath(repoRoot), merged);
  return merged;
}

export function defaultUserSettings() {
  return {
    profile: {
      name: '',
    },
    uiLocale: 'en', // UI language for app chrome
    uiLang: null, // 'nl' | 'en-GB' | null
  };
}

export async function readUserSettings(repoRoot, email) {
  const raw = await readJsonIfExists(
    userSettingsPath(repoRoot, email)
  );
  const obj = raw && typeof raw === 'object' ? raw : {};
  const defaults = defaultUserSettings();
  const profile =
    obj.profile && typeof obj.profile === 'object' ? obj.profile : {};
  const name =
    typeof profile.name === 'string' ? profile.name : '';
  const uiLang = normalizeSupportedLang(obj.uiLang);
  const uiLocale = normalizeUiLocale(obj.uiLocale) || defaults.uiLocale;
  return {
    ...defaults,
    profile: { name: String(name || '').trim() },
    uiLocale,
    uiLang,
  };
}

export async function writeUserSettings(repoRoot, email, next) {
  const prev = await readUserSettings(repoRoot, email);
  const nextProfile =
    next?.profile && typeof next.profile === 'object'
      ? next.profile
      : {};
  const name =
    typeof nextProfile?.name === 'string'
      ? String(nextProfile.name).trim()
      : prev.profile.name;
  const uiLocale = normalizeUiLocale(next?.uiLocale) || prev.uiLocale;
  const uiLang = normalizeSupportedLang(next?.uiLang);
  const merged = {
    ...prev,
    profile: { name },
    uiLocale,
    ...(uiLang ? { uiLang } : { uiLang: null }),
  };
  await writeJsonAtomic(userSettingsPath(repoRoot, email), merged);
  return merged;
}


