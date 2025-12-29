import { t } from '../../../lib/ui-i18n.js';

function countSentences(text) {
  const s = String(text || '').trim();
  if (!s) return 0;
  // Rough heuristic: count sentence-ending punctuation.
  const matches = s.match(/[.!?]+/g);
  return matches ? matches.length : 1;
}

export function openDescriptionModal({
  h,
  root,
  api,
  toast,
  pres,
  id,
  context = 'publish', // 'publish' | 'share'
  openOverlayClosers,
  requestSave,
} = {}) {
  return new Promise((resolve) => {
    const backdrop = h('div', { class: 'modal-backdrop' });
    const modal = h('div', { class: 'modal' });

    const close = ({ ok } = {}) => {
      try {
        document.removeEventListener('keydown', onKey);
        backdrop.remove();
      } finally {
        openOverlayClosers?.delete(close);
        resolve({ ok: !!ok });
      }
    };

    const header = h('div', { class: 'row spread' });
    const title = h('h2', {
      text:
        context === 'share'
          ? t(
              'editor.descriptionModal.title.share',
              'Add a description before sharing'
            )
          : t(
              'editor.descriptionModal.title.publish',
              'Add a description before publishing'
            ),
    });
    const closeBtn = h('button', {
      class: 'btn btn-secondary',
      text: t('common.close', 'Close'),
      onclick: () => close({ ok: false }),
    });
    header.append(title, closeBtn);

    const hint = h('div', {
      class: 'help modal-hint',
      text: t(
        'editor.descriptionModal.hint',
        'This becomes the public meta description and is included in integrations. Keep it short: exactly two sentences.'
      ),
    });

    if (typeof pres.description !== 'string') pres.description = '';
    const ta = h('textarea', {
      class: 'form-input',
      style: 'min-height:120px;',
      value: String(pres.description || ''),
      placeholder: t(
        'editor.descriptionModal.placeholder',
        'Two-sentence description…'
      ),
      autofocus: true,
    });

    const status = h('div', { class: 'help modal-status', text: '' });
    const sync = () => {
      const v = String(ta.value || '');
      const n = v.length;
      const max = 600;
      const sCount = countSentences(v);
      if (!v.trim()) {
        status.textContent = t(
          'editor.descriptionModal.required',
          'Please enter a description.'
        );
        return;
      }
      if (n > max) {
        status.textContent = t(
          'editor.descriptionModal.tooLong',
          'Too long ({n}/{max}). Please shorten.',
          { n: String(n), max: String(max) }
        );
        return;
      }
      if (sCount !== 2) {
        status.textContent = t(
          'editor.descriptionModal.twoSentences',
          'Aim for exactly two sentences.'
        );
        return;
      }
      status.textContent = t(
        'editor.descriptionModal.ok',
        'Looks good.'
      );
    };
    ta.addEventListener('input', sync);

    let busy = false;
    const setBusy = (v) => {
      busy = !!v;
      btnCancel.disabled = busy;
      btnContinue.disabled = busy;
      btnGenerate.disabled = busy;
      ta.disabled = busy;
    };

    const btnRow = h('div', { class: 'row is-end is-mt-8' });
    const btnGenerate = h('button', {
      class: 'btn btn-secondary',
      text: t('editor.descriptionModal.generate', 'Generate with AI'),
      onclick: async () => {
        if (busy) return;
        setBusy(true);
        try {
          const resp = await api(`/api/presentations/${id}/description/generate`, {
            method: 'POST',
            body: JSON.stringify({}),
          });
          const d = typeof resp?.description === 'string' ? resp.description : '';
          if (!d.trim()) throw new Error(t('editor.descriptionModal.generateFailed', 'Could not generate a description.'));
          ta.value = d.trim();
          sync();
        } catch (e) {
          toast?.error?.(String(e?.message || e), { id: 'desc-generate' });
        } finally {
          setBusy(false);
        }
      },
    });

    const btnCancel = h('button', {
      class: 'btn btn-secondary',
      text: t('common.cancel', 'Cancel'),
      onclick: () => close({ ok: false }),
    });

    const btnContinue = h('button', {
      class: 'btn btn-primary',
      text: t('common.continue', 'Continue'),
      onclick: async () => {
        if (busy) return;
        const v = String(ta.value || '').trim();
        if (!v) {
          sync();
          return;
        }
        if (v.length > 600) {
          sync();
          return;
        }
        // Don't hard-block on sentence counting; just guide. User asked for exactly two
        // sentences, but punctuation heuristics are imperfect.
        pres.description = v;
        try {
          setBusy(true);
          await requestSave?.();
        } catch {
          // ignore; user can still proceed (server will accept), but keep the UI responsive.
        } finally {
          setBusy(false);
        }
        close({ ok: true });
      },
    });

    btnRow.append(btnGenerate, btnCancel, btnContinue);

    const onKey = (e) => {
      if (e.key === 'Escape') close({ ok: false });
    };
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close({ ok: false });
    });

    modal.append(header, hint, ta, status, btnRow);
    backdrop.append(modal);
    root.append(backdrop);
    openOverlayClosers?.add(close);
    document.addEventListener('keydown', onKey);
    sync();
    try {
      ta.focus();
      ta.select();
    } catch {
      // ignore
    }
  });
}








