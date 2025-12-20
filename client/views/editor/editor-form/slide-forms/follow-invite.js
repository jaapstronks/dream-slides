export function renderFollowInviteForm({
  h,
  form,
  slide,
  fieldText,
  fieldTextarea,
  markDirty,
  rerenderSlideList,
  rerenderPreview,
  scheduleUiRefresh,
} = {}) {
  if (!slide.content || typeof slide.content !== 'object') slide.content = {};

  const targetLangRaw = String(slide.content?.targetLang || '').trim();
  const targetLang = targetLangRaw === 'en-GB' ? 'en-GB' : 'nl';
  const targetLabel = targetLang === 'en-GB' ? 'Engels' : 'Nederlands';

  const expl = h('div', {
    class: 'help',
    style:
      'padding:10px; border-radius:12px; border:1px solid rgba(255,255,255,0.12); background: rgba(0,0,0,0.16); line-height: 1.45;',
    text: 'Deze “Follow-along invite” slide is automatisch aangemaakt voor tijdens presenteren aan een publiek met een mix van Nederlands/Engels. De QR-code opent live de andere taalversie (follow-along). Deze slide wordt niet meegenomen in publiceren of exports. Je kunt hem wel uitzetten; hij blijft in de lijst staan (grijs) maar wordt overgeslagen tijdens presenteren.',
  });
  form.append(expl);

  const toggleRow = h('label', {
    class: 'row',
    style: 'gap:10px; align-items:center; padding-top: 4px;',
  });
  const cb = h('input', { type: 'checkbox' });
  cb.checked = slide.content.enabled !== false;
  cb.addEventListener('change', () => {
    slide.content.enabled = !!cb.checked;
    markDirty?.();
    rerenderSlideList?.();
    rerenderPreview?.();
    scheduleUiRefresh?.();
  });
  toggleRow.append(
    cb,
    h('div', { class: 'help', text: 'Gebruik deze slide tijdens presenteren' })
  );
  form.append(toggleRow);

  form.append(
    fieldText(`Titel (${targetLabel})`, slide.content.customTitle || '', (v) => {
      slide.content.customTitle = v;
      markDirty?.();
      scheduleUiRefresh?.();
    })
  );
  form.append(
    fieldTextarea(
      `Tekst (${targetLabel})`,
      slide.content.customBody || '',
      'Leeg laten = standaardtekst.',
      (v) => {
        slide.content.customBody = v;
        markDirty?.();
        scheduleUiRefresh?.();
      }
    )
  );
}


