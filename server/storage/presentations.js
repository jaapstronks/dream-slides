export async function listPresentations(repoRoot) {
  const mod = await import('./presentations/list.js');
  return await mod.listPresentations(repoRoot);
}

export async function getPresentation(repoRoot, id) {
  const mod = await import('./presentations/crud.js');
  return await mod.getPresentation(repoRoot, id);
}

export async function createPresentation(repoRoot, body) {
  const mod = await import('./presentations/crud.js');
  return await mod.createPresentation(repoRoot, body);
}

export async function updatePresentation(
  repoRoot,
  id,
  body,
  opts
) {
  const mod = await import('./presentations/crud.js');
  return await mod.updatePresentation(repoRoot, id, body, opts);
}

export async function deletePresentation(repoRoot, id) {
  const mod = await import('./presentations/crud.js');
  return await mod.deletePresentation(repoRoot, id);
}

export async function duplicatePresentation(repoRoot, id, opts) {
  const mod = await import('./presentations/crud.js');
  return await mod.duplicatePresentation(repoRoot, id, opts);
}
