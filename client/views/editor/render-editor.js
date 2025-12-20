import { createEditorController } from './editor-controller.js';

export async function renderEditor(
  root,
  id,
  { nav, user } = {}
) {
  const controller = await createEditorController({
    root,
    id,
    nav,
    user,
  });
  return controller.detach;
}


