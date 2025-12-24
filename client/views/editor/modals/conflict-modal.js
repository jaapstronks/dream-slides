import { fmtDate } from '../../../lib/format.js';
import { t } from '../../../lib/ui-i18n.js';

function safeString(v) {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

async function copyText(text) {
  const t = String(text || '');
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch {
    // Fallback for older browsers / permission issues
    try {
      // eslint-disable-next-line no-alert
      prompt(
        t(
          'editor.conflict.copyPrompt',
          'Copy your version below (Ctrl/Cmd+C):'
        ),
        t
      );
      return true;
    } catch {
      return false;
    }
  }
}

export function openConflictModal({
  h,
  root,
  pres,
  conflictDetails,
  openOverlayClosers,
} = {}) {
  const backdrop = h('div', { class: 'modal-backdrop' });
  const modal = h('div', { class: 'modal' });

  const header = h('div', { class: 'row spread' });
  const title = h('h2', {
    text: t('editor.conflict.title', 'Could not save (conflict)'),
  });
  const closeBtn = h('button', {
    class: 'btn btn-secondary',
    text: t('common.close', 'Close'),
    onclick: () => close(),
  });
  header.append(title, closeBtn);

  const who = safeString(conflictDetails?.updatedBy || '');
  const when = conflictDetails?.modified ? fmtDate(conflictDetails.modified) : '';
  const hint = h('div', {
    class: 'help modal-hint',
    text: who || when
      ? t(
          'editor.conflict.hint',
          'This presentation was saved by {who}{whenPart}.',
          {
            who: who || t('editor.conflict.someoneElse', 'someone else'),
            whenPart: when ? ` (${when})` : '',
          }
        )
      : t(
          'editor.conflict.hintFallback',
          'This presentation was saved by someone else.'
        ),
  });

  const help = h('div', {
    class: 'help',
    text:
      t(
        'editor.conflict.help',
        'Reload to get the latest version. If you’re worried about losing your changes: copy your version as JSON first.'
      ),
  });

  const row = h('div', { class: 'row is-wrap is-mt-8' });
  const btnCopy = h('button', {
    class: 'btn btn-secondary',
    text: t('editor.conflict.copyMine', 'Copy my version (JSON)'),
    onclick: async () => {
      const ok = await copyText(JSON.stringify(pres, null, 2));
      if (ok) btnCopy.textContent = t('common.copied', 'Copied');
      setTimeout(() => {
        btnCopy.textContent = t('editor.conflict.copyMine', 'Copy my version (JSON)');
      }, 1600);
    },
  });
  const btnReload = h('button', {
    class: 'btn btn-primary',
    text: t('common.reload', 'Reload'),
    onclick: () => {
      location.reload();
    },
  });
  row.append(btnCopy, btnReload);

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

  modal.append(header, hint, help, row);
  backdrop.append(modal);
  root.append(backdrop);
  openOverlayClosers?.add(close);
  document.addEventListener('keydown', onKey);
}




