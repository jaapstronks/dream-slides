export const PHOSPHOR_ICON_NAMES = [
  // Curated list (kept small on purpose). These names must match files we vendor from @phosphor-icons/core.
  'user',
  'lightbulb',
  'rocket-launch',
  'target',
  'magnifying-glass',
  'users',
  'users-three',
  'handshake',
  'shield-check',
  'sparkle',
  'leaf',
  'globe',
  'cpu',
  'gear',
  'code',
  'book-open',
  'brain',
  'check-circle',
  'warning-circle',
  'info',
  'arrow-right',
  'arrow-up',
  'arrows-clockwise',
  'calendar',
  'camera',
  'chat-circle-dots',
  'clipboard-text',
  'coins',
  'cloud',
  'link',
  'database',
  'envelope',
  'flag',
  'graduation-cap',
  'heart',
  'file-text',
  'chart-line-up',
  'map-pin',
  'microphone',
  'palette',
  'presentation',
  'star',
  'timer',
  'trend-up',
  'video-camera',
];

export function phosphorIconUrl(name) {
  const n = String(name || '').trim();
  if (!n) return '';
  // Only allow safe filenames to prevent weird paths.
  if (!/^[a-z0-9-]+$/.test(n)) return '';
  return `/client/vendor/phosphor-icons/regular/${n}.svg`;
}

















