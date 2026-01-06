import { fmtDate } from '../../../lib/format.js';
import { displayNameFromEmail } from '../../../lib/user-format.js';
import { createModal } from '../../../lib/modal.js';
import { t } from '../../../lib/ui-i18n.js';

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
  const modal = createModal(h, {
    title: t('editor.versions.title', 'Versions'),
    hint: t(
      'editor.versions.hint',
      'Versions are "save points" and automatic snapshots. Restore first creates a backup snapshot.'
    ),
  });

  const status = h('div', { class: 'small modal-status', text: '' });
  const listEl = h('div', { class: 'stack is-gap-sm' });

  const setStatus = (text) => {
    status.textContent = String(text || '');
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
                  t('editor.versions.restoreAborted', 'Could not save; restore aborted.')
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

  modal.content.append(h('div', { class: 'row' }, [savePointBtn]), status, listEl);
  modal.show(root, openOverlayClosers);
  load();
}
