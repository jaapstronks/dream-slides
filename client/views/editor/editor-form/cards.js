export function removeCardAtIndex(slide, idx1) {
  const clampCount = () =>
    Math.max(
      1,
      Math.min(4, Number(slide?.content?.cardCount || 4) || 4)
    );
  const count = clampCount();
  const idx = Math.max(1, Math.min(count, Number(idx1) || 1));
  if (count <= 1) return false;

  // Shift cards up from idx..count-1
  for (let i = idx; i < count; i += 1) {
    const nextLabel = slide.content?.[`card${i + 1}Label`] || '';
    const nextBody = slide.content?.[`card${i + 1}Body`] || '';
    slide.content[`card${i}Label`] = nextLabel;
    slide.content[`card${i}Body`] = nextBody;
  }
  // Clear last
  slide.content[`card${count}Label`] = '';
  slide.content[`card${count}Body`] = '';
  slide.content.cardCount = String(count - 1);
  return true;
}

export function removeIconGridCardAtIndex(slide, idx1) {
  const clampCount = () =>
    Math.max(
      1,
      Math.min(6, Number(slide?.content?.cardCount || 6) || 6)
    );
  const count = clampCount();
  const idx = Math.max(1, Math.min(count, Number(idx1) || 1));
  if (count <= 1) return false;

  for (let i = idx; i < count; i += 1) {
    slide.content[`card${i}Icon`] = slide.content?.[`card${i + 1}Icon`] || '';
    slide.content[`card${i}Title`] =
      slide.content?.[`card${i + 1}Title`] || '';
    slide.content[`card${i}Body`] = slide.content?.[`card${i + 1}Body`] || '';
  }
  slide.content[`card${count}Icon`] = '';
  slide.content[`card${count}Title`] = '';
  slide.content[`card${count}Body`] = '';
  slide.content.cardCount = String(count - 1);
  return true;
}

export function removeTeamCardAtIndex(slide, idx1) {
  const MAX = 12;
  const clampCount = () =>
    Math.max(
      1,
      Math.min(MAX, Number(slide?.content?.cardCount || 1) || 1)
    );
  const count = clampCount();
  const idx = Math.max(1, Math.min(count, Number(idx1) || 1));
  if (count <= 1) return false;

  for (let i = idx; i < count; i += 1) {
    slide.content[`card${i}Image`] = slide.content?.[`card${i + 1}Image`] || '';
    slide.content[`card${i}Name`] = slide.content?.[`card${i + 1}Name`] || '';
    slide.content[`card${i}Byline`] =
      slide.content?.[`card${i + 1}Byline`] || '';
  }
  slide.content[`card${count}Image`] = '';
  slide.content[`card${count}Name`] = '';
  slide.content[`card${count}Byline`] = '';
  slide.content.cardCount = String(count - 1);
  return true;
}

export function removeLogoWallItemAtIndex(slide, idx1) {
  const MAX = 12;
  const clampCount = () =>
    Math.max(
      1,
      Math.min(MAX, Number(slide?.content?.logoCount || 1) || 1)
    );
  const count = clampCount();
  const idx = Math.max(1, Math.min(count, Number(idx1) || 1));
  if (count <= 1) return false;

  for (let i = idx; i < count; i += 1) {
    slide.content[`logo${i}Image`] = slide.content?.[`logo${i + 1}Image`] || '';
    slide.content[`logo${i}Name`] = slide.content?.[`logo${i + 1}Name`] || '';
  }
  slide.content[`logo${count}Image`] = '';
  slide.content[`logo${count}Name`] = '';
  slide.content.logoCount = String(count - 1);
  return true;
}


