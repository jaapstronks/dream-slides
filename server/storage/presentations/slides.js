import crypto from 'node:crypto';

export function normalizeSlides(slides) {
  if (!Array.isArray(slides)) return [];
  return slides.map((s) => ({
    ...s,
    id: typeof s?.id === 'string' && s.id ? s.id : crypto.randomUUID(),
    content:
      s?.type === 'poll-slide'
        ? {
            ...(s?.content && typeof s.content === 'object' ? s.content : {}),
            pollId:
              typeof s?.content?.pollId === 'string' && s.content.pollId.trim()
                ? s.content.pollId.trim()
                : crypto.randomUUID(),
          }
        : s?.content,
  }));
}













