function uuid() {
  return globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : String(Math.random()).slice(2);
}

export function getOrCreateQaUserId() {
  const KEY = 'qa.userId';
  const existing = String(localStorage.getItem(KEY) || '').trim();
  if (existing) return existing;
  const v = uuid();
  try {
    localStorage.setItem(KEY, v);
  } catch {
    // ignore
  }
  return v;
}

export function getQaName() {
  const KEY = 'qa.name';
  return String(localStorage.getItem(KEY) || '').trim().slice(0, 60);
}

export function setQaName(name) {
  const KEY = 'qa.name';
  const v = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  try {
    if (!v) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, v);
  } catch {
    // ignore
  }
  return v;
}

function keyMyQuestions(presentationId) {
  return `qa.myQuestions.${String(presentationId || '').trim()}`;
}

function keyUpvoted(presentationId) {
  return `qa.upvoted.${String(presentationId || '').trim()}`;
}

function readJsonArray(key) {
  try {
    const raw = String(localStorage.getItem(key) || '').trim();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function writeJsonArray(key, arr) {
  try {
    localStorage.setItem(key, JSON.stringify(arr));
  } catch {
    // ignore
  }
}

export function getMyQuestionIds(presentationId) {
  return readJsonArray(keyMyQuestions(presentationId));
}

export function addMyQuestionId(presentationId, questionId) {
  const id = String(questionId || '').trim();
  if (!id) return;
  const k = keyMyQuestions(presentationId);
  const arr = readJsonArray(k);
  if (!arr.includes(id)) arr.push(id);
  writeJsonArray(k, arr);
}

export function removeMyQuestionId(presentationId, questionId) {
  const id = String(questionId || '').trim();
  if (!id) return;
  const k = keyMyQuestions(presentationId);
  const arr = readJsonArray(k).filter((x) => x !== id);
  writeJsonArray(k, arr);
}

export function hasUpvoted(presentationId, questionId) {
  const id = String(questionId || '').trim();
  if (!id) return false;
  return readJsonArray(keyUpvoted(presentationId)).includes(id);
}

export function markUpvoted(presentationId, questionId) {
  const id = String(questionId || '').trim();
  if (!id) return;
  const k = keyUpvoted(presentationId);
  const arr = readJsonArray(k);
  if (!arr.includes(id)) arr.push(id);
  writeJsonArray(k, arr);
}


