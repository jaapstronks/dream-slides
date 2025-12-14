import { api } from '../lib/api.js';
import { logout } from '../lib/auth.js';
import { h } from '../lib/dom.js';
import { renderSlideElement } from '../lib/slide-render.js';

export async function renderPresenter(root, id, { nav, user } = {}) {
  const pres = await api(`/api/presentations/${id}`);
  const shell = h('div', { class: 'presenter-shell' });
  const top = h('div', { class: 'presenter-topbar' });
  const actions = h('div', { class: 'presenter-actions' });
  const syncFullscreenClass = () => {
    // Use a class as a reliable cross-browser hook for fullscreen styling.
    document.documentElement.classList.toggle('is-fullscreen', !!document.fullscreenElement);
  };
  const goToEditor = () => {
    // Prefer SPA navigation; fallback to hard navigation (works even in a fresh tab).
    if (typeof nav === 'function') nav(`/app/${id}`);
    else location.href = `/app/${id}`;
  };
  const toggleFullscreen = () => {
    // Prefer fullscreening the presenter container (more reliable than fullscreening <html> in some browsers).
    if (!document.fullscreenElement) {
      const p = (shell.requestFullscreen && shell.requestFullscreen()) ||
        (document.documentElement.requestFullscreen && document.documentElement.requestFullscreen());
      if (p?.catch) p.catch(() => {});
    } else {
      const p = document.exitFullscreen && document.exitFullscreen();
      if (p?.catch) p.catch(() => {});
    }
  };

  actions.append(
    h('button', { class: 'btn btn-secondary', text: 'Edit', onclick: () => goToEditor() }),
    h('button', { class: 'btn btn-secondary', text: 'Fullscreen', onclick: () => toggleFullscreen() }),
    h('button', {
      class: 'btn btn-secondary',
      text: 'Sign out',
      onclick: async () => {
        await logout();
        nav?.('/login');
      },
    }),
    h('div', { class: 'presenter-help', text: '←/→ or Space · F fullscreen · Esc edit/exit' })
  );

  top.append(h('div', { class: 'presenter-title', text: pres.title }), actions);

  const deck = h('div', { id: 'deck', class: 'deck', 'aria-live': 'polite' });
  const progress = h('div', { class: 'presenter-progress' });
  const progressText = h('div', { class: 'presenter-progress-text' });
  const progressBar = h('div', { class: 'presenter-progress-bar' });
  const progressFill = h('div', { class: 'presenter-progress-fill' });
  progressBar.append(progressFill);
  progress.append(progressText, progressBar);

  shell.append(top, deck, progress);
  root.append(shell);

  const slides = (pres.slides || []).map((s) => {
    const section = h('section', { class: 'deck-slide', 'data-slide-id': s.id });
    section.append(renderSlideElement(s));
    return section;
  });
  for (const s of slides) deck.append(s);

  let idx = 0;
  const clamp = (n) => Math.max(0, Math.min(slides.length - 1, n));
  const show = (i) => {
    idx = clamp(i);
    slides.forEach((s, j) => s.classList.toggle('is-active', j === idx));
    progressText.textContent = `${idx + 1} / ${slides.length}`;
    progressFill.style.width = slides.length ? `${((idx + 1) / slides.length) * 100}%` : '0%';
  };
  const next = () => show(idx + 1);
  const prev = () => show(idx - 1);

  const onKeyDown = (e) => {
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
      e.preventDefault();
      next();
    }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
      e.preventDefault();
      prev();
    }
    if (e.key === 'Home') {
      e.preventDefault();
      show(0);
    }
    if (e.key === 'End') {
      e.preventDefault();
      show(slides.length - 1);
    }
    if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      toggleFullscreen();
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (document.fullscreenElement) {
        document.exitFullscreen();
      } else {
        goToEditor();
      }
    }
  };

  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('fullscreenchange', syncFullscreenClass);
  syncFullscreenClass();
  window.addEventListener(
    'popstate',
    () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', syncFullscreenClass);
      document.documentElement.classList.remove('is-fullscreen');
    },
    { once: true }
  );

  show(idx);
}


