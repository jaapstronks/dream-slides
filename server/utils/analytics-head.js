function boolEnv(key, defaultValue = false) {
  const v = process.env[key];
  if (v == null) return !!defaultValue;
  const s = String(v).trim().toLowerCase();
  if (!s) return !!defaultValue;
  return s === '1' || s === 'true' || s === 'yes' || s === 'on';
}

function strEnv(key) {
  const v = process.env[key];
  const s = String(v == null ? '' : v).trim();
  return s || '';
}

function escAttr(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function safeB64ToUtf8(s) {
  const raw = String(s || '').trim();
  if (!raw) return '';
  try {
    const buf = Buffer.from(raw, 'base64');
    const out = buf.toString('utf8');
    return String(out || '').trim();
  } catch {
    return '';
  }
}

function joinUrl(base, path) {
  const b = String(base || '').trim().replace(/\/+$/, '');
  const p = String(path || '').trim().replace(/^\/+/, '');
  if (!b || !p) return '';
  return `${b}/${p}`;
}

/**
 * Build a string of HTML tags to inject into <head>.
 *
 * This intentionally stays dependency-free and "preset-based":
 * - Prefer simple env-based config (GTM / Matomo / Plausible)
 * - Provide an escape hatch for custom HTML snippets (raw or base64)
 *
 * NOTE: A raw HTML snippet is inherently powerful. Treat env vars as
 * operator-controlled input (not user-provided) and document accordingly.
 */
export function analyticsHeadHtml({
  context = 'app', // 'app' | 'published' | 'embed' | 'export'
  sandbox = false,
} = {}) {
  if (boolEnv('DISABLE_ANALYTICS', false)) return '';
  if (sandbox && !boolEnv('ANALYTICS_ALLOW_IN_SANDBOX', false)) return '';
  if (context === 'embed' && !boolEnv('ANALYTICS_INCLUDE_EMBEDS', false))
    return '';
  if (context === 'export' && !boolEnv('ANALYTICS_INCLUDE_EXPORTS', false))
    return '';

  const out = [];

  // Escape hatch: custom snippet
  const customB64 = safeB64ToUtf8(strEnv('ANALYTICS_HEAD_HTML_B64'));
  const customRaw = strEnv('ANALYTICS_HEAD_HTML');
  const custom = customB64 || customRaw;
  if (custom) {
    out.push(`<!-- Analytics: custom head HTML -->\n${custom}`);
  }

  // Google Tag Manager (GTM)
  const gtmId = strEnv('GTM_CONTAINER_ID');
  if (gtmId) {
    const safeId = escAttr(gtmId);
    out.push(
      [
        '<!-- Analytics: Google Tag Manager -->',
        '<script>',
        "(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':",
        "new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],",
        "j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=",
        "'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);",
        `})(window,document,'script','dataLayer','${safeId}');`,
        '</script>',
        '<!-- End Analytics: Google Tag Manager -->',
      ].join('\n')
    );
  }

  // Matomo (self-hosted analytics)
  const matomoUrl = strEnv('MATOMO_URL').replace(/\/+$/, '');
  const matomoSiteId = strEnv('MATOMO_SITE_ID');
  if (matomoUrl && matomoSiteId) {
    const requireConsent = boolEnv('MATOMO_REQUIRE_CONSENT', false);
    const disableCookies = boolEnv('MATOMO_DISABLE_COOKIES', true);
    const trackLinks = boolEnv('MATOMO_TRACK_LINKS', true);

    const safeBase = escAttr(matomoUrl);
    const safeSiteId = escAttr(matomoSiteId);
    out.push(
      [
        '<!-- Analytics: Matomo -->',
        '<script>',
        '  var _paq = window._paq = window._paq || [];',
        requireConsent ? "  _paq.push(['requireConsent']);" : '',
        disableCookies ? "  _paq.push(['disableCookies']);" : '',
        trackLinks ? "  _paq.push(['trackPageView']);\n  _paq.push(['enableLinkTracking']);" : "  _paq.push(['trackPageView']);",
        "  (function() {",
        `    var u="${safeBase}/";`,
        "    _paq.push(['setTrackerUrl', u+'matomo.php']);",
        `    _paq.push(['setSiteId', '${safeSiteId}']);`,
        '    var d=document, g=d.createElement("script"), s=d.getElementsByTagName("script")[0];',
        '    g.async=true; g.src=u+"matomo.js"; s.parentNode.insertBefore(g,s);',
        '  })();',
        '</script>',
        '<!-- End Analytics: Matomo -->',
      ]
        .filter(Boolean)
        .join('\n')
    );
  }

  // Plausible (privacy-friendly analytics; supports self-hosted)
  const plausibleDomain = strEnv('PLAUSIBLE_DOMAIN');
  if (plausibleDomain) {
    const plausibleBase = strEnv('PLAUSIBLE_URL') || 'https://plausible.io';
    const scriptSrc = joinUrl(plausibleBase, '/js/script.js');
    out.push(
      [
        '<!-- Analytics: Plausible -->',
        `<script defer data-domain="${escAttr(
          plausibleDomain
        )}" src="${escAttr(scriptSrc)}"></script>`,
        '<!-- End Analytics: Plausible -->',
      ].join('\n')
    );
  }

  return out.length ? out.join('\n') + '\n' : '';
}








