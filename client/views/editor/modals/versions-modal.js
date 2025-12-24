import { fmtDate } from '../../../lib/format.js';
import { t } from '../../../lib/ui-i18n.js';

function displayNameFromEmail(email) {
  const raw = String(email || '').trim();
  if (!raw) return t('common.unknown', 'Unknown');
  if (!raw.includes('@')) return raw;
  const local = raw.split('@')[0];
  const cleaned = local
    .replaceAll('.', ' ')
    .replaceAll('_', ' ')
    .replaceAll('-', ' ');
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (!parts.length) return raw;
  const cap = (s) => s.slice(0, 1).toUpperCase() + s.slice(1);
  return parts.slice(0, 3).map(cap).join(' ');
}

export function openVersionsModal({
  h,
  api,
  root,
  pres,
  id,
  requestSave,
  isDirty,
  openOverlayClosers,
  onRestored,
} = {}) {
  const backdrop = h('div', { class: 'modal-backdrop' });
  const modal = h('div', { class: 'modal' });

  const header = h('div', { class: 'row spread' });
  const title = h('h2', {
    text: t('editor.versions.title', 'Versions'),
  });
  const closeBtn = h('button', {
    class: 'btn btn-secondary',
    text: t('common.close', 'Close'),
    onclick: () => close(),
  });
  header.append(title, closeBtn);

  const hint = h('div', {
    class: 'help modal-hint',
    text:
      t(
        'editor.versions.hint',
        'Versions are “save points” and automatic snapshots. Restore first creates a backup snapshot.'
      ),
  });

  const status = h('div', { class: 'small modal-status', text: '' });
  const listEl = h('div', { class: 'stack is-gap-sm' });

  const setStatus = (t) => {
    status.textContent = String(t || '');
  };

  const load = async () => {
    setStatus(t('common.loading', 'Loading…'));
    listEl.innerHTML = '';
    try {
      const versions = await api(`/api/presentations/${id}/versions`);
      const arr = Array.isArray(versions) ? versions : [];
      if (!arr.length) {
        listEl.append(
          h('div', {
            class: 'help',
            text: t('editor.versions.empty', 'No versions yet.'),
          })
        );
        setStatus('');
        return;
      }
      for (const v of arr) {
        const who = displayNameFromEmail(v?.createdBy);
        const when = fmtDate(v?.created);
        const reason = String(v?.reason || '').trim() || 'snapshot';
        const label = String(v?.label || '').trim();
        const row = h('div', { class: 'row spread editor-callout' });
        const left = h('div', { class: 'stack is-gap-xs' }, [
          h('div', {
            class: 'field-label',
            text: label
              ? `${label}`
              : reason === 'manual'
              ? 'Save point'
              : reason === 'pre_restore'
              ? 'Backup (pre-restore)'
              : reason === 'restore'
              ? 'Restore'
              : 'Autosave snapshot',
          }),
          h('div', {
            class: 'help',
            text: `${who} · ${when}`,
          }),
        ]);

        const restoreBtn = h('button', {
          class: 'btn btn-secondary',
          text: t('editor.versions.restore', 'Restore'),
          onclick: async () => {
            if (isDirty?.()) {
              setStatus(t('common.savingFirst', 'Saving first…'));
              await requestSave?.();
              if (isDirty?.()) {
                setStatus(
                  t(
                    'editor.versions.restoreAborted',
                    'Could not save; restore aborted.'
                  )
                );
                return;
              }
            }
            const ok = confirm(
              t(
                'editor.versions.confirmRestore',
                'Restore this version? The current state will first be saved as a backup.'
              )
            );
            if (!ok) return;
            setStatus(t('editor.versions.restoring', 'Restoring…'));
            try {
              const resp = await api(
                `/api/presentations/${id}/versions/${v.id}/restore`,
                {
                  method: 'POST',
                  headers: {
                    'If-Match': String(Number(pres?.revision) || 1),
                  },
                }
              );
              const updated = resp?.presentation;
              if (updated && typeof updated === 'object') {
                pres.revision = updated.revision ?? pres.revision;
                pres.modified = updated.modified ?? pres.modified;
                pres.updatedBy = updated.updatedBy ?? pres.updatedBy;
              }
              setStatus('Hersteld. Herladen…');
              onRestored?.(resp);
              // Simplest + safest way to ensure editor state matches the restored deck.
              location.reload();
            } catch (e) {
              setStatus(String(e?.message || e));
            }
          },
        });

        row.append(left, restoreBtn);
        listEl.append(row);
      }
      setStatus('');
    } catch (e) {
      setStatus(String(e?.message || e));
    }
  };

  const savePointBtn = h('button', {
    class: 'btn btn-primary',
    text: 'Save point maken',
    onclick: async () => {
      if (isDirty?.()) {
        setStatus('Eerst opslaan…');
        await requestSave?.();
        if (isDirty?.()) {
          setStatus('Kon niet opslaan; save point afgebroken.');
          return;
        }
      }
      setStatus('Save point maken…');
      try {
        await api(`/api/presentations/${id}/versions`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        await load();
        setStatus('Save point opgeslagen.');
        setTimeout(() => setStatus(''), 1600);
      } catch (e) {
        setStatus(String(e?.message || e));
      }
    },
  });

  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };

  const close = () => {
    try {
      document.removeEventListener('keydown', onKey);
      backdrop.remove();
    } finally {
      openOverlayClosers?.delete(close);
    }
  };

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  modal.append(header, hint, h('div', { class: 'row' }, [savePointBtn]), status, listEl);
  backdrop.append(modal);
  root.append(backdrop);
  openOverlayClosers?.add(close);
  document.addEventListener('keydown', onKey);
  load();
}




