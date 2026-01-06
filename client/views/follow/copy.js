export const COPY = {
  nl: {
    title: 'Live meekijken',
    notStarted: 'De presentatie is nog niet gestart.',
    ended: 'De presentatie is niet actief (meer).',
    translating: 'Bezig met vertalen… (dit scherm ververst automatisch)',
    translatingWithProgress: ({ missing, jobStatus }) => {
      if (jobStatus === 'running') {
        return missing && missing > 0
          ? `Bezig met vertalen (${missing} ${missing === 1 ? 'onderdeel' : 'onderdelen'})… Dit scherm ververst automatisch.`
          : 'Bezig met vertalen… Dit scherm ververst automatisch.';
      }
      if (jobStatus === 'done' && missing && missing > 0) {
        return 'Vertaling bijna klaar… Dit scherm ververst automatisch.';
      }
      return 'Vertaling wordt voorbereid… Even geduld, dit scherm ververst automatisch.';
    },
    connecting: 'Verbinden…',
    qaTitle: 'Q&A',
    qaName: 'Je naam (optioneel)',
    qaNameUnset: 'Naam instellen',
    qaNameSet: 'Naam:',
    qaPlaceholder: 'Stel je vraag…',
    qaAsk: 'Vraag',
    qaEmpty: 'Nog geen vragen. Stel de eerste vraag!',
    qaPromoted: 'Wordt behandeld (toegevoegd aan de presentatie)',
    qaTranslatedFromEn: 'vertaald uit Engels',
    qaTranslatedFromNl: 'vertaald uit Nederlands',
    qaViewOriginal: 'Toon origineel',
    qaViewTranslation: 'Toon vertaling',
    interactionTitle: 'Meedoen',
    interactionLoading: 'Laden…',
    interactionOpen: 'Stem nu.',
    interactionClosed: 'Stemmen is gesloten.',
    interactionThanks: 'Dank! Je stem is opgeslagen.',
  },
  'en-GB': {
    title: 'Live follow-along',
    notStarted: "The presentation hasn't started yet.",
    ended: 'The presentation is not active (anymore).',
    translating: 'Translating… (this page will auto-refresh)',
    translatingWithProgress: ({ missing, jobStatus }) => {
      if (jobStatus === 'running') {
        return missing && missing > 0
          ? `Translating (${missing} ${missing === 1 ? 'item' : 'items'})… This page will auto-refresh.`
          : 'Translating… This page will auto-refresh.';
      }
      if (jobStatus === 'done' && missing && missing > 0) {
        return 'Translation almost ready… This page will auto-refresh.';
      }
      return 'Preparing translation… Please wait, this page will auto-refresh.';
    },
    connecting: 'Connecting…',
    qaTitle: 'Q&A',
    qaName: 'Your name (optional)',
    qaNameUnset: 'Set name',
    qaNameSet: 'Name:',
    qaPlaceholder: 'Ask a question…',
    qaAsk: 'Ask',
    qaEmpty: 'No questions yet. Ask the first one!',
    qaPromoted: 'Will be addressed (added to the deck)',
    qaTranslatedFromEn: 'translated from English',
    qaTranslatedFromNl: 'translated from Dutch',
    qaViewOriginal: 'View original',
    qaViewTranslation: 'View translation',
    interactionTitle: 'Participate',
    interactionLoading: 'Loading…',
    interactionOpen: 'Vote now.',
    interactionClosed: 'Voting is closed.',
    interactionThanks: 'Thanks! Your vote was saved.',
  },
};


