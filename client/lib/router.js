let renderFn = () => {};

export function setRenderer(fn) {
  renderFn = fn;
}

export function startRouter() {
  window.addEventListener('popstate', () => renderFn());
}

export function nav(to) {
  let dest = String(to || '/');
  history.pushState(null, '', dest);
  renderFn();
}

export function route() {
  const url = new URL(location.href);
  const p = url.pathname;
  if (p === '/' || p === '/app') return { name: 'list' };
  if (p === '/login') return { name: 'login' };
  const m = p.match(/^\/app\/([^/]+)$/);
  if (m) return { name: 'edit', id: m[1] };
  const pm = p.match(/^\/present\/([^/]+)$/);
  if (pm) return { name: 'present', id: pm[1] };
  const nm = p.match(/^\/notes\/([^/]+)$/);
  if (nm) return { name: 'notes', sessionId: nm[1] };
  const jm = p.match(/^\/notes-join\/([^/]+)$/);
  if (jm) return { name: 'notesJoin', sessionId: jm[1] };
  const pollm = p.match(/^\/poll\/([^/]+)$/);
  if (pollm) return { name: 'poll', pollId: pollm[1] };
  const fm = p.match(/^\/follow\/([^/]+)$/);
  if (fm) return { name: 'follow', presentationId: fm[1] };
  const mm = p.match(/^\/moderate\/([^/]+)$/);
  if (mm) return { name: 'moderate', presentationId: mm[1] };
  return { name: 'list' };
}


