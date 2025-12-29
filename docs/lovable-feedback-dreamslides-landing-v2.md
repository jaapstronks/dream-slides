# Feedback v2 for Lovable: DreamSlides landing page (critical review + next iteration brief)

Context: this supersedes `docs/lovable-feedback-dreamslides-landing.md` after recent design/copy updates and a deeper pass on messaging accuracy (self-hosted vs “EU-based”, exports visualization, and product proof).

## Executive summary (what to fix first)

- **Headline**: “Presentations you can host yourself.” is true but generic. We should lead with **control + interoperability + public values**, not just hosting.
- **EU wording**: avoid implying it’s “EU-based”. It’s **self-hosted**, so it can run anywhere; the accurate claim is **EU-ready / EU-friendly** (privacy posture, minimal dependencies, operator clarity, optional EU AI vendor like Mistral).
- **“See it in action” layout**: small images won’t communicate editor/presenter/follow well. Use a **large stage**: either stacked feature demos (recommended) or a carousel/tabs with a single big viewport.
- **Exports visualization**: exports aren’t best shown as tiny screenshots. Treat exports like a **capability matrix** with file-format chips + short outcomes + one large “handoff bundle” visual.

---

## Headline options (stronger + more specific)

Pick one direction and commit to it; keep it concrete and non-hypey.

### Option set A — sovereignty/control first

1. **Slides you control.**
2. **Presentations without platform lock‑in.**
3. **A self‑hosted presentation system for public values.**

### Option set B — web publishing + interoperability first

4. **Publish decks like websites. Host them anywhere.**
5. **From deck to web, PDF, PNG, and embed—without lock‑in.**
6. **Presentations that travel: exportable, embeddable, portable.**

### Option set C — governance + teams first (still sovereignty-aligned)

7. **Brand‑governed presentations, without the SaaS.**
8. **Consistent decks, fast production, and boring ops.**
9. **Governed slide building blocks for teams that need consistency.**

### Option set D — short + paired with an explanatory subhead

10. **DreamSlides: self‑hosted presentations.**

**Recommended combo**:

- Headline: **“Presentations without platform lock‑in.”**
- Subhead: “Self-hosted slide building blocks, bilingual decks, follow‑along, and interoperable exports. Runs on infrastructure you control—EU or anywhere.”

---

## Copy corrections (accuracy + tone)

### Replace “EU-hostable” in hero copy

Problem: “EU-hostable” can be misread as “EU-only” or “EU-based”. For a self-hosted product, the accurate promise is “host it yourself anywhere”, plus “EU-ready posture”.

**Suggested pattern**:

- In the **hero**: “Host it anywhere. Keep control.”
- In **Values**: “EU-ready by design: privacy posture, data minimization, boring ops, operator clarity.”

Concrete replacement snippets:

- **Instead of**: “EU-hostable”
- **Use**: “EU‑ready”, “EU‑friendly”, or “built with EU public-sector expectations in mind”

### Be precise about AI / LLMs

What’s true in this repo:

- AI is **optional** (can be disabled, and demo mode may run without it).
- The UI has an LLM vendor concept (OpenAI / Claude / Mistral), and server includes a Mistral provider.

So: we can mention it as an optional capability, not a core dependency.

**Suggested wording**:

- “Optional AI helpers (pluggable providers; can be disabled entirely).”
- “Supports multiple LLM vendors, including **Mistral** (EU-based provider), where configured.”

Avoid:

- “EU compliant” (too legal-sounding unless you have a compliance pack)
- “No data leaves your org” (false if you enable a hosted LLM)

---

## “See it in action”: make it a big, proof-first Product Tour

### Why small images won’t work

The key differentiators (editor UX, presenter tools, follow‑along, interactions) require readability and motion/flow. Small tiles become decorative, not persuasive.

### Recommended approach (best UX + simplest to implement)

Use **stacked big panels** (each is a large stage with a short explanation):

1. **Editor** (big stage)
   - Large screenshot/placeholder or short looping clip
   - 3 bullets: “governed slide types”, “bilingual workflow”, “fast building”
2. **Presenter + Notes companion** (big stage)
   - Large screenshot/clip
   - 3 bullets: “step-by-step”, “mobile notes”, “remote control (optional)”
3. **Audience follow‑along + interactions** (big stage)
   - Large screenshot/clip
   - 3 bullets: “join on phone”, “polls/likert/feedback”, “results on screen”

**Interaction pattern**:

- Desktop: each stage is a 2-column layout (text + big visual)
- Mobile: stacked (text above visual)

### Alternative approach (if you strongly want a single viewport)

Use **tabs** (not a carousel) with one big viewport:

- Tabs: Editor · Presenter · Follow‑along · Exports
- Viewport switches content instantly (with reduced-motion support)

Why tabs > carousel:

- Carousels hide content and reduce scannability
- Tabs are more accessible and easier to use with keyboard

---

## Exports: visualize outcomes, not screenshots

Exports are best sold as **capability + portability**, not as “tiny previews”.

### Recommended exports section layout

**A) Format chips + outcomes**

- A row/grid of chips: **HTML (offline)** · **PDF** · **PNG** · **JSON** · **PPTX (best‑effort)**
- Each chip expands (accordion) to show 1–2 lines:
  - “HTML: standalone offline file (assets embedded).”
  - “PNG: slide images for social or handoff.”
  - “JSON: portable deck format for pipelines and future imports.”

**B) One strong “handoff bundle” visual**

Show one large illustration (not a screenshot):

- A “bundle” card that visually contains:
  - `deck.html`
  - `slides.pdf`
  - `slides/001.png …`
  - `deck.json`
  - `deck.pptx`

This communicates interoperability instantly without requiring real export renders.

**C) One sentence that nails the point**

- “Your deck is not trapped in one tool: publish it, embed it, or hand it off as files.”

---

## Public values section: make it sharper and less “generic values”

Use 4 cards with concrete, operator-facing claims:

- **Digital sovereignty**
  - “Run on infrastructure you control. No mandatory cloud dependency.”
- **Data minimization**
  - “No tracking by default. Clear data model and storage.”
- **Operational clarity**
  - “File-based storage and straightforward backups.”
- **Accessibility baseline**
  - “Public/shared decks behave like real websites: semantic HTML + keyboard support.”

Optional 5th (only if you have space):

- **Interoperability**
  - “Portable deck format + exports + embeddable player.”

---

## Suggested section order (to reduce “claims before proof”)

If you can only change one structural thing: move proof up.

Recommended:

1. Hero (with big visual stage placeholder)
2. Product Tour (big stages)
3. Public values
4. Interoperability
5. Exports (as capability + bundle visual)
6. How it works (deploy/run)
7. Sandbox CTA (repeat)
8. Docs & links

---

## Concrete edits to the current brief/prompt (what to tell Lovable next)

- Replace hero headline/subhead with one of the recommended pairs above.
- Replace “EU-hostable” wording in hero; move EU messaging into Values as “EU‑ready posture”.
- Replace “See it in action” small tiles with a **Product Tour** section using:
  - stacked big panels, or
  - tabs + one big viewport
- Replace “Exports” from screenshots to:
  - format chips + short outcomes
  - one big “handoff bundle” illustration
- Keep the **language switch UI** present but non-functional (as already decided).

---

## Open questions (to finalize next iteration)

1. **Do we want to mention AI at all on the landing page**, or keep it out until we have a cleaner “AI posture” write-up? (I lean: mention it lightly as “optional”.)
2. For the Product Tour visuals: do we prefer **static screenshots** (fast) or **short looping clips** (higher conversion)?
3. For the sandbox CTA: do we want to explicitly say “**no uploads + no AI** in sandbox” (strong expectation setting), or keep it softer?






