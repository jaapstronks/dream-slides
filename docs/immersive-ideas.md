# Immersive ideas for the CIIIC presentation system

Goal: make decks feel more “XR-native” (spatial, interactive, alive) while staying reliable in browser-based presentation environments.

This document lists feature options and classifies them by difficulty to implement.

## Difficulty rubric

- **Quick win (S)**: 0.5–2 days. Mostly UI + existing browser APIs. Low risk.
- **Medium (M)**: 3–10 days. Some new data model/routes, realtime wiring, or non-trivial UI.
- **Hard (L)**: 2–6+ weeks. WebGL/shaders, complex realtime, multi-device sync, or major editor/runtime refactors.

Notes:

- Many ideas have a “simple v1” and a “premium v2”. Start with v1 and keep the UX hooks stable.
- Prefer “tasteful motion + clear purpose” over constant effects.

---

## A) Spatial / 3D-feeling motion language

### A1. Parallax layer transitions (S→M)

- **What**: allow slide content to have layers (background / mid / foreground) that move at different speeds on transitions.
- **Why it pops**: creates depth without full 3D.
- **Implementation notes**: CSS transforms with `translate3d`, `perspective`, `will-change`; authoring could be automatic (e.g., image background is layer 0, text layer 1).

### A2. “Stage tilt” / subtle perspective based on pointer (S)

- **What**: slight 3D tilt of the current slide when moving mouse (or touch).
- **Why it pops**: feels tactile and modern, especially with XR branding.
- **Implementation notes**: optional toggle; throttle pointer events; keep intensity low; disable on reduced motion.

### A3. Camera-pan / focus transitions (M)

- **What**: instead of simple slide cuts, animate a camera pan/zoom to the next slide’s focal area.
- **Why it pops**: feels like navigating a scene rather than flipping pages.
- **Implementation notes**: define focal point per slide (center by default; editor can set); animate container transform.

### A4. XR-inspired transition presets (M)

- **What**: a curated set like “hologram scan”, “portal”, “warp”, “slice reveal”, “particle dissolve”.
- **Why it pops**: gives a distinctive “immersive” identity.
- **Implementation notes**: build a small preset library; keep “Showmode” vs “Minimal” intensity switch.

### A5. WebGL shader transitions (L)

- **What**: fragment-shader transitions (refraction, ripple, glitch, film-burn, volumetric light).
- **Why it pops**: premium cinematic feel.
- **Implementation notes**: WebGL canvas compositing; texture swap; performance + fallback paths required.

---

## B) Live audience participation (QR + realtime)

### B1. Poll slide type (M)

- **What**: presenter starts a poll; audience scans QR to vote; results animate live in the deck.
- **Why it pops**: “the room” becomes part of the content.
- **Implementation notes**: create an audience “session page”; store votes server-side; push updates via SSE/WebSocket; add rate limiting.

### B2. Word cloud / short answers (M→L)

- **What**: open question; live word cloud + clustering; moderation controls.
- **Why it pops**: dynamic visuals, feels alive.
- **Implementation notes**: v1 show list + frequency bars (M); v2 layout word cloud + clustering (L).

### B3. Q&A queue with moderation (M)

- **What**: audience submits questions; presenter can approve/pin; show “upvoted” list.
- **Why it pops**: structured interactivity, reduces awkward “hands up”.
- **Implementation notes**: simple CRUD + realtime; anti-spam (cooldowns, per-device token).

### B4. “Choose the next section” branching deck (M)

- **What**: audience vote decides next branch; deck navigates automatically.
- **Why it pops**: interactive narrative.
- **Implementation notes**: define slide “branches” as sections; presenter can override; keep deterministic navigation.

### B5. Confidence meter / “too fast?” (S→M)

- **What**: audience page has a simple slider; presenter sees aggregated gauge.
- **Why it pops**: real-time feedback loop.
- **Implementation notes**: aggregated metric only; update every N seconds to reduce noise.

### B6. Audience companion mode (M)

- **What**: QR opens a synced “mini deck” with links, glossary, and per-slide resources.
- **Why it pops**: multi-device experience, more like an event app.
- **Implementation notes**: sync current slide index; optional “follow presenter” toggle; keep privacy in mind.

---

## C) Immersive content slide types

### C1. 360° image/video viewer slide (M)

- **What**: equirectangular media with drag-to-look; optional hotspots.
- **Why it pops**: directly matches XR subject matter.
- **Implementation notes**: start with a lightweight viewer (canvas/WebGL); v1 no hotspots, v2 with hotspots/annotations.

### C2. 3D model slide (glTF) (M→L)

- **What**: embed a glTF model viewer with lighting presets, orbit controls, annotations.
- **Why it pops**: “real” 3D inside the deck.
- **Implementation notes**: v1 use `<model-viewer>` (M); v2 custom three.js pipeline + annotations + performance tuning (L).

### C3. Interactive timeline / map slide (M)

- **What**: filterable timeline of projects, map of regions, cohorts, themes.
- **Why it pops**: turns reporting into exploration.
- **Implementation notes**: define a small dataset schema; reusable components; keep keyboard accessibility.

### C4. Embedded mini-simulations (L)

- **What**: interactive demos (comfort vs immersion trade-offs, budget sliders, etc.) synced to narrative.
- **Why it pops**: “playable” slides.
- **Implementation notes**: strong sandboxing needed; performance concerns; requires a component/plugin architecture.

---

## D) Presenter “stagecraft” tools

### D1. Spotlight / dimmer (S)

- **What**: presenter highlights a region; rest dims/blur.
- **Why it pops**: feels like a live show, improves clarity.
- **Implementation notes**: overlay mask; keyboard controls; store per-slide spotlight presets.

### D2. Laser pointer with tasteful trails (S)

- **What**: pointer mode with smoothing and subtle trail fade.
- **Why it pops**: feels premium and purposeful.
- **Implementation notes**: canvas overlay or DOM; disable in edit mode.

### D3. Live annotation ink that fades (S→M)

- **What**: draw on slides; ink fades after X seconds or can be cleared.
- **Why it pops**: more “live”.
- **Implementation notes**: canvas overlay; optional persistent per-session.

### D4. Step-based choreography per slide (M)

- **What**: slide has “steps” that trigger animations (builds), spotlight changes, or media cues.
- **Why it pops**: controlled reveals, cinematic pacing.
- **Implementation notes**: author steps in editor; runtime step controller; keep deterministic rendering.

---

## E) Audio / haptics / sensory polish

### E1. Section stingers + whooshes (S)

- **What**: optional sound pack for transitions/section breaks.
- **Why it pops**: event-like feel.
- **Implementation notes**: must respect autoplay policies; preloading; volume slider; off by default.

### E2. Spatial-ish audio cues (L)

- **What**: subtle panning cues tied to motion/spotlight.
- **Why it pops**: “space” feeling.
- **Implementation notes**: WebAudio routing; requires careful restraint and accessibility considerations.

---

## F) AI that feels “magical” (and useful)

### F1. AI generates a slide (you likely already have) (S→M)

- **What**: prompt → slide(s) with structure + visuals suggestions.
- **Why it pops**: transforms authoring speed.
- **Implementation notes**: keep controls for tone/style; track provenance (what AI changed).

### F2. AI suggests motion style for a section (M)

- **What**: “make this section feel futuristic” → consistent transition + build presets across selected slides.
- **Why it pops**: cohesive cinematic identity, not random effects.
- **Implementation notes**: AI picks from a constrained preset set; never arbitrary CSS.

### F3. Live “Q&A to summary slide” (M)

- **What**: after Q&A, generate a takeaway slide from audience questions + notes.
- **Why it pops**: feels like a responsive, living deck.
- **Implementation notes**: needs stored Q&A data; human review before inserting.

---

## G) Multi-device / XR-adjacent modes

### G1. “Audience AR moment” link per slide (M→L)

- **What**: slide can show a QR that launches a WebAR snippet tied to that moment (e.g., place a logo/model in the room).
- **Why it pops**: literally immersive.
- **Implementation notes**: v1 just deep-links to a hosted WebAR page (M); v2 authoring + assets pipeline (L).

### G2. “Follow along” mode with per-slide resources (M)

- **What**: audience sees current slide + extra links, citations, forms.
- **Why it pops**: turns presentation into an experience app.
- **Implementation notes**: requires session management + privacy; allow opt-out.

---

## H) Safety, performance, and accessibility (non-negotiable)

### H1. Motion intensity + reduced-motion support (S)

- **What**: global “Minimal / Standard / Showmode” and respect `prefers-reduced-motion`.
- **Why it matters**: avoids nausea, ensures professionalism.

### H2. Fallback paths (S→M)

- **What**: “no WebGL”, “low power mode”, offline-friendly assets.
- **Why it matters**: reliability in venues.

---

## Suggested “Make it pop” starter pack (high impact, low risk)

If you want a cohesive first milestone without overbuilding:

- **(S)** Stage tilt (subtle) + 2–3 XR-inspired transition presets (CSS-based)
- **(S)** Spotlight tool + laser pointer
- **(M)** Poll slide type with QR + live results
- **(M)** Audience companion page (follow presenter) with links + glossary
- **(S)** Motion intensity toggle + reduced-motion compliance
