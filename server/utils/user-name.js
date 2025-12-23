// Central place to derive a display-friendly name for a logged-in user.
// Used by AI and external integrations (e.g. Notion) that want a stable
// "human-ish" identifier even when auth users don't have names configured.

const NAME_BY_EMAIL_FALLBACK = {
  'jaap@ciiic.nl': 'Jaap Stronks',
  'annemaryn@ciiic.nl': 'Annemaryn Koedood',
  'heleen@ciiic.nl': 'Heleen Rouw',
  'dominique@ciiic.nl': 'Dominique van Ratingen',
  'christel@ciiic.nl': 'Christel van Grinsven',
  'ferry@ciiic.nl': 'Ferry Hogenboom',
  'joram.nauta@tno.nl': 'Joram Nauta',
  'gjalt.loots@tno.nl': 'Gjalt Loots',
};

export function getDisplayNameForUser(authedUser) {
  const email = String(authedUser?.email || '').trim().toLowerCase();
  const name = String(authedUser?.name || '').trim();
  return String(name || NAME_BY_EMAIL_FALLBACK[email] || '').trim();
}


