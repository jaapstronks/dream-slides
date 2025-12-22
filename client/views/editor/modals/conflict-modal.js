import { fmtDate } from '../../../lib/format.js';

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
      prompt('Kopieer hieronder je versie (Ctrl/Cmd+C):', t);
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
  const title = h('h2', { text: 'Opslaan lukt niet (conflict)' });
  const closeBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Sluiten',
    onclick: () => close(),
  });
  header.append(title, closeBtn);

  const who = safeString(conflictDetails?.updatedBy || '');
  const when = conflictDetails?.modified ? fmtDate(conflictDetails.modified) : '';
  const hint = h('div', {
    class: 'help modal-hint',
    text: who || when
      ? `Deze presentatie is tussendoor opgeslagen door ${who || 'iemand anders'}${when ? ` (${when})` : ''}.`
      : 'Deze presentatie is tussendoor opgeslagen door iemand anders.',
  });

  const help = h('div', {
    class: 'help',
    text:
      'Herlaad om de nieuwste versie te krijgen. Als je bang bent om je wijzigingen te verliezen: kopieer eerst je versie als JSON.',
  });

  const row = h('div', { class: 'row is-wrap is-mt-8' });
  const btnCopy = h('button', {
    class: 'btn btn-secondary',
    text: 'Kopieer mijn versie (JSON)',
    onclick: async () => {
      const ok = await copyText(JSON.stringify(pres, null, 2));
      if (ok) btnCopy.textContent = 'Gekopieerd';
      setTimeout(() => {
        btnCopy.textContent = 'Kopieer mijn versie (JSON)';
      }, 1600);
    },
  });
  const btnReload = h('button', {
    class: 'btn btn-primary',
    text: 'Herlaad',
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


