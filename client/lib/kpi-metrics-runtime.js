function prefersReducedMotion() {
  try {
    return (
      globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ===
      true
    );
  } catch {
    return false;
  }
}

function parseNumberLoose(raw) {
  const s0 = String(raw || '').trim();
  if (!s0) return null;

  // Extract the first "number-ish" run so values like "35%" or "€ 1.200" can still animate.
  const m = s0.match(/-?[\d\s.,]+/);
  if (!m?.[0]) return null;
  const numRun = m[0];

  // Normalize whitespace
  const s = numRun.replace(/\s+/g, '');

  // Decide decimal separator by last occurrence.
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  let normalized = s;

  if (lastDot !== -1 && lastComma !== -1) {
    const decimalSep = lastDot > lastComma ? '.' : ',';
    const thousandSep = decimalSep === '.' ? ',' : '.';
    normalized = normalized.split(thousandSep).join('');
    if (decimalSep === ',') normalized = normalized.replace(',', '.');
  } else if (lastComma !== -1) {
    // Only commas: infer whether comma is decimal or thousands separator.
    const digitsAfter = s.length - lastComma - 1;
    const commaCount = (s.match(/,/g) || []).length;
    if (commaCount > 1) {
      // Multiple commas => thousands separators, no decimals.
      normalized = s.split(',').join('');
    } else if (digitsAfter === 3 && lastComma > 0) {
      // Single comma with 3 digits after => thousands separator (e.g., 1,200).
      normalized = s.split(',').join('');
    } else if (digitsAfter > 0 && digitsAfter <= 6) {
      // Decimal comma (e.g., 1,2 or 1,25)
      normalized = s.replace(',', '.');
    } else {
      normalized = s.split(',').join('');
    }
  } else if (lastDot !== -1) {
    // Only dots: infer whether dot is decimal or thousands separator (EU uses dot for thousands).
    const dotCount = (s.match(/\./g) || []).length;
    const digitsAfter = s.length - lastDot - 1;
    if (dotCount > 1) {
      // Multiple dots => likely thousands separators (e.g., 1.234.567)
      normalized = s.split('.').join('');
    } else if (digitsAfter === 3 && lastDot > 0) {
      // Single dot with 3 digits after => thousands separator (e.g., 1.200)
      normalized = s.split('.').join('');
    } else {
      // Treat as decimal dot
      normalized = s;
    }
  }

  const n = Number.parseFloat(normalized);
  if (!Number.isFinite(n)) return null;
  return n;
}

function inferDecimals(raw) {
  const s = String(raw || '').trim().replace(/\s+/g, '');
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  const idx = Math.max(lastDot, lastComma);
  if (idx === -1) return 0;
  const dec = s.length - idx - 1;
  return dec >= 0 && dec <= 6 ? dec : 0;
}

function formatNumber(n, decimals) {
  try {
    // Force European-style separators regardless of browser locale.
    return new Intl.NumberFormat('nl-NL', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(n);
  } catch {
    return decimals ? n.toFixed(decimals) : String(Math.round(n));
  }
}

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

function initCountUpForMetric(metricEl, valueNumEl) {
  const original = String(valueNumEl.textContent || '').trim();
  const target = parseNumberLoose(original);
  if (target == null) return () => {};

  const decimals = inferDecimals(original);
  let raf = 0;
  let running = false;

  // Keep original in dataset for safety.
  valueNumEl.dataset.kpiTargetText = original;
  valueNumEl.dataset.kpiTargetNumber = String(target);

  const startIfVisible = () => {
    // Presenter renders the whole deck at once. Only animate when this metric is on the
    // active slide; otherwise it may animate off-screen and appear "broken".
    const deckSection = metricEl.closest?.('section.deck-slide');
    if (deckSection && !deckSection.classList.contains('is-active')) return;
    if (metricEl.classList.contains('sb-step-hidden')) return;
    if (valueNumEl.dataset.kpiAnimated === '1') return;
    if (running) return;

    running = true;
    // Only when we actually start do we reset to 0 (avoid weird "all zeros" states).
    valueNumEl.textContent = formatNumber(0, decimals);
    const start = performance.now();
    const duration = 1400;

    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const v = target * easeOutCubic(t);
      valueNumEl.textContent = formatNumber(v, decimals);
      if (t < 1) raf = requestAnimationFrame(tick);
      else {
        valueNumEl.textContent = formatNumber(target, decimals);
        valueNumEl.dataset.kpiAnimated = '1';
        running = false;
      }
    };
    raf = requestAnimationFrame(tick);
  };

  // React to presenter step mode toggling visibility via class changes.
  const mo = new MutationObserver(() => startIfVisible());
  try {
    mo.observe(metricEl, {
      attributes: true,
      attributeFilter: ['class'],
    });
  } catch {
    // ignore
  }

  // React to presenter activation changes (slide becoming active).
  const deckSection = metricEl.closest?.('section.deck-slide');
  const mo2 =
    deckSection && deckSection.querySelector
      ? new MutationObserver(() => startIfVisible())
      : null;
  if (mo2 && deckSection) {
    try {
      mo2.observe(deckSection, {
        attributes: true,
        attributeFilter: ['class'],
      });
    } catch {
      // ignore
    }
  }

  // Fallback: start when the element actually becomes visible in the viewport.
  const io =
    globalThis.IntersectionObserver && metricEl?.getBoundingClientRect
      ? new IntersectionObserver(
          (entries) => {
            if (entries.some((e) => e.isIntersecting)) startIfVisible();
          },
          { threshold: 0.15 }
        )
      : null;
  try {
    io?.observe?.(metricEl);
  } catch {
    // ignore
  }

  // Also attempt on init (non-step mode, or first visible metric).
  startIfVisible();

  return () => {
    try {
      mo.disconnect();
    } catch {
      // ignore
    }
    try {
      mo2?.disconnect?.();
    } catch {
      // ignore
    }
    try {
      io?.disconnect?.();
    } catch {
      // ignore
    }
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };
}

export function initKpiMetricsSlides(rootEl) {
  if (!rootEl?.querySelectorAll) return () => {};
  if (prefersReducedMotion()) return () => {};

  const selector = '.slide-kpi-metrics[data-count-up="1"]';
  // Note: in most callers `rootEl` *is* the slide element; querySelectorAll() won't include
  // the root element itself, so we must handle that explicitly.
  const slides = [
    ...(rootEl.matches?.(selector) ? [rootEl] : []),
    ...Array.from(rootEl.querySelectorAll(selector)),
  ];
  if (!slides.length) return () => {};

  const cleanups = [];
  for (const slideEl of slides) {
    const metrics = Array.from(
      slideEl.querySelectorAll(
        '.kpi-metric:not(.is-empty) .kpi-value-num[data-kpi-countup="1"]'
      )
    );
    for (const valueNumEl of metrics) {
      const metricEl = valueNumEl.closest('.kpi-metric');
      if (!metricEl) continue;
      cleanups.push(initCountUpForMetric(metricEl, valueNumEl));
    }
  }

  return () => {
    for (const fn of cleanups) {
      try {
        fn?.();
      } catch {
        // ignore
      }
    }
    cleanups.length = 0;
  };
}


