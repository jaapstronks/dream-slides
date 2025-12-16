import {
  appendQuery,
  bgClass,
  BUNNY_PLAYER_COLORS,
  bunnyEmbedUrlFromInput,
  cryptoUuid,
  esc,
  pickAltText,
  vimeoEmbedUrl,
  youtubeEmbedUrl,
} from '../helpers.js';

export default {
  label: 'Videodia',
  fields: [
    {
      key: 'title',
      label: 'Titel (optioneel)',
      type: 'string',
      required: false,
      maxLength: 100,
    },
    {
      key: 'source',
      label:
        'Video-URL of Bunny-ID (YouTube/Vimeo-URL, Bunny embed-URL of Bunny video-UUID)',
      type: 'string',
      required: true,
      maxLength: 400,
    },
    {
      key: 'background',
      label: 'Achtergrond',
      type: 'enum',
      required: false,
      options: ['lime', 'mist'],
    },
    {
      key: 'autoplay',
      label: 'Automatisch afspelen',
      type: 'enum',
      required: false,
      options: ['off', 'on'],
    },
    {
      key: 'bunnyLibraryId',
      label: 'Bunny library-ID (optioneel)',
      type: 'string',
      required: false,
      maxLength: 20,
    },
  ],
  defaults: {
    title: '',
    // Default Bunny video: "Ride the immersive wave"
    source: '3045cc09-605c-40d9-aa76-9ace93e7f637',
    background: 'mist',
    autoplay: 'off',
    bunnyLibraryId: '366590',
  },
  renderHtml: (content, slide, ctx) => {
    const bg = bgClass(content?.background || 'mist');
    const isThumb = ctx?.mode === 'thumb';
    const autoplayOn = !isThumb && content?.autoplay === 'on';
    const title =
      typeof content?.title === 'string' && content.title.trim()
        ? `<h2 class="heading">${esc(content.title.trim())}</h2>`
        : '';

    const sourceRaw = String(content?.source || '').trim();
    const libId =
      typeof content?.bunnyLibraryId === 'string' && content.bunnyLibraryId.trim()
        ? content.bunnyLibraryId.trim()
        : '366590';

    const yt = youtubeEmbedUrl(sourceRaw);
    const vm = vimeoEmbedUrl(sourceRaw);
    const bunny = bunnyEmbedUrlFromInput(sourceRaw, {
      libraryId: libId,
    });

    let embed = '';
    let provider = '';
    let needsPlayerJs = false;
    if (yt) {
      provider = 'youtube';
      embed = appendQuery(
        yt,
        autoplayOn
          ? { autoplay: 1, mute: 1 }
          : isThumb
          ? { autoplay: 0, mute: 1 }
          : { autoplay: 0 }
      );
    } else if (vm) {
      provider = 'vimeo';
      embed = appendQuery(
        vm,
        autoplayOn
          ? { autoplay: 1, muted: 1 }
          : isThumb
          ? { autoplay: 0, muted: 1 }
          : { autoplay: 0 }
      );
    } else if (bunny) {
      provider = 'bunny';
      embed = appendQuery(
        bunny,
        autoplayOn
          ? {
              autoplay: 'true',
              loop: 'true',
              muted: 'true',
              preload: 'true',
              responsive: 'true',
              ...BUNNY_PLAYER_COLORS,
            }
          : {
              // Thumbnails must never produce sound (or autoplay).
              ...(isThumb ? { autoplay: 'false', muted: 'true' } : {}),
              preload: 'true',
              responsive: 'true',
              ...BUNNY_PLAYER_COLORS,
            }
      );
      needsPlayerJs = !isThumb;
    }

    const iframeId = `video-${esc(slide?.id || cryptoUuid())}`;
    const allow = isThumb
      ? 'accelerometer; gyroscope; encrypted-media; picture-in-picture; fullscreen'
      : 'accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen';
    const iframeTitle = pickAltText({
      explicit: content?.title,
      fallbacks: [provider ? `${provider} video` : '', 'Video'],
      hardFallback: 'Video',
    });
    const frame = embed
      ? `
            <div class="video-frame">
              <iframe
                id="${iframeId}"
                class="video-iframe"
                src="${esc(embed)}"
                title="${esc(iframeTitle)}"
                frameborder="0"
                loading="lazy"
                allow="${allow}"
                allowfullscreen
                data-video-provider="${esc(provider)}"
                ${needsPlayerJs ? 'data-bunny-playerjs="1"' : ''}
              ></iframe>
            </div>
          `
      : `
            <div class="video-empty">
              <div class="help">Paste a YouTube/Vimeo URL or a Bunny video UUID.</div>
            </div>
          `;

    return `
        <div class="slide slide-video ${bg}">
          <div class="slide-inner">
            ${title}
            ${frame}
          </div>
        </div>
      `;
  },
};




