function clamp0(n) {
  return Math.max(0, Number(n || 0) || 0);
}

export function createFollowInteractionStorage({ presentationId } = {}) {
  const VOTE_STORAGE_PREFIX = 'ps.follow.vote.v1';
  const FEEDBACK_STORAGE_PREFIX = 'ps.follow.feedback.v1';
  const FEEDBACK_DRAFT_PREFIX = 'ps.follow.feedback.draft.v1';

  const voteStorageKey = (slideId) => {
    const pid = String(presentationId || '').trim();
    const sid = String(slideId || '').trim();
    if (!pid || !sid) return '';
    return `${VOTE_STORAGE_PREFIX}.${pid}.${sid}`;
  };

  const feedbackStorageKey = (slideId) => {
    const pid = String(presentationId || '').trim();
    const sid = String(slideId || '').trim();
    if (!pid || !sid) return '';
    return `${FEEDBACK_STORAGE_PREFIX}.${pid}.${sid}`;
  };

  const feedbackDraftKey = (slideId) => {
    const pid = String(presentationId || '').trim();
    const sid = String(slideId || '').trim();
    if (!pid || !sid) return '';
    return `${FEEDBACK_DRAFT_PREFIX}.${pid}.${sid}`;
  };

  const readStoredVote = (slideId) => {
    const key = voteStorageKey(slideId);
    if (!key) return null;
    try {
      const raw = localStorage.getItem(key);
      if (raw == null) return null;
      const n = Number(raw);
      if (!Number.isFinite(n)) return null;
      return clamp0(n);
    } catch {
      return null;
    }
  };

  const writeStoredVote = (slideId, v) => {
    const key = voteStorageKey(slideId);
    if (!key) return;
    try {
      if (v == null) localStorage.removeItem(key);
      else localStorage.setItem(key, String(clamp0(v)));
    } catch {
      // ignore storage failures (private mode / quota / disabled)
    }
  };

  const readStoredFeedback = (slideId) => {
    const key = feedbackStorageKey(slideId);
    if (!key) return null;
    try {
      const raw = localStorage.getItem(key);
      if (raw == null) return null;
      const t = String(raw || '').trim();
      return t ? t : null;
    } catch {
      return null;
    }
  };

  const writeStoredFeedback = (slideId, text) => {
    const key = feedbackStorageKey(slideId);
    if (!key) return;
    try {
      const t = typeof text === 'string' ? text.trim() : '';
      if (!t) localStorage.removeItem(key);
      else localStorage.setItem(key, t);
    } catch {
      // ignore
    }
  };

  const readDraftFeedback = (slideId) => {
    const key = feedbackDraftKey(slideId);
    if (!key) return '';
    try {
      const raw = sessionStorage.getItem(key);
      return typeof raw === 'string' ? raw : '';
    } catch {
      return '';
    }
  };

  const writeDraftFeedback = (slideId, text) => {
    const key = feedbackDraftKey(slideId);
    if (!key) return;
    try {
      const t = typeof text === 'string' ? text : '';
      if (!t) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, t);
    } catch {
      // ignore
    }
  };

  return {
    readStoredVote,
    writeStoredVote,
    readStoredFeedback,
    writeStoredFeedback,
    readDraftFeedback,
    writeDraftFeedback,
  };
}


