import { $ } from './lib/dom.js';
import { route, nav, setRenderer, startRouter } from './lib/router.js';
import { renderList } from './views/list.js';
import { renderEditor } from './views/editor.js';
import { renderPresenter } from './views/presenter.js';

async function render() {
  const r = route();
  const root = $('#app');
  root.innerHTML = '';
  if (r.name === 'list') return await renderList(root, { nav });
  if (r.name === 'edit') return await renderEditor(root, r.id, { nav });
  if (r.name === 'present') return await renderPresenter(root, r.id, { nav });
}

setRenderer(render);
startRouter();
render();


