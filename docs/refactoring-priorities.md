# Refactoring priorities: do we refactor more, or build features? (2025-12-20)

## Current recommendation

**We can primarily build features now.** The refactor pass removed the biggest “change-risk multipliers” (drift in ID generation, inline-style strings scattered in JS, and the biggest switchboard entrypoints).

Refactoring is still valuable, but it should be **targeted and opportunistic**:
- Do refactors when you touch an area anyway, or when a module becomes a merge/conflict hotspot.
- Avoid broad “cleanup sweeps” unless there’s a clear payoff (reliability, correctness, or speed of feature delivery).

## Why it’s reasonable to focus on features

- **Hotspots are down**: `npm run audit` shows no remaining 500+ LOC hand-written modules (only a vendored QR lib is > 500).
- **UI maintainability improved**: common layout patterns live in CSS instead of `style: '...'` strings embedded throughout view code.
- **Core editor setup is now structured**: editor machinery is split into:
  - **model loading/normalization**
  - **controller wiring**
  - **lifecycle / cleanup**
  This makes the editor easier to extend without “touching everything”.

## What’s still worth refactoring (and how urgent it is)

### High urgency (do soon if you touch these)

- **`server/storage/questions.js` (~491)** and **`server/storage/present-sessions.js` (~486)**:
  - These are close to hotspot size and are high-impact for correctness (data integrity, session behavior).
  - Recommendation: keep an eye on churn; slice by responsibility when adding features.

### Medium urgency (do when you feel friction)

- **Large CSS modules** like `client/styles/base/02-lists-and-thumbs.css` (~496):
  - Not inherently “bad”, but can become hard to reason about if new UI variants pile on.
  - Recommendation: split only when you see repeated patterns or conflicting concerns (thumbs vs lists vs editor).

- **Editor UI wiring (`client/views/editor/editor-controller.js` ~438)**:
  - This is intentional “machinery”; it’s OK to be a bit larger than leaf modules.
  - Recommendation: extract only if adding a new subsystem (e.g. collaboration, plugin hooks) would otherwise tangle with unrelated wiring.

### Low urgency (mostly leave as-is)

- **Vendored libs** (`client/vendor/qrcode-generator.js`):
  - Recommendation: don’t refactor; replace upstream if needed.

## Decision checklist (use this when choosing refactor vs feature)

Refactor **now** if one of these is true:
- The next feature would require touching 4+ unrelated concerns in the same file.
- You repeatedly see regressions because state/cleanup is implicit.
- The module is a frequent merge-conflict hotspot.
- You need to make behavior testable (pure functions / stable seams).

Build the feature **now** if:
- You can implement it by extending one subsystem at a time with clear boundaries.
- The current structure allows “additive” changes without risky rewiring.

## Suggested next refactor bets (small, high leverage)

- Add a **dependency-injection seam** for the editor controller (pass `api/toast/logout` as deps) to enable lightweight unit tests.
- Add a **minimal test harness** for pure logic hotspots (translation picking, OpenAI JSON extraction, chart parsing) if you start seeing regressions.




