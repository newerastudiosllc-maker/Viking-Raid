# Localization Plan — Viking Raid

This is groundwork for translating the game. No code changes are included.
The goal is to move player-facing text out of the code into locale files so a
new language can be added without editing game logic.

## What exists now

- English text is hardcoded in three main places:
  - `index.html`: static labels, buttons, headings, modal text.
  - `js/ui.js`: most dynamic labels, toasts, modal text, and share text.
  - `js/data.js`: names, descriptions, legend rows, achievements, and What's
    New entries.
- `js/config.js` has some English error and shop text passed through UI helpers;
  `js/cloud.js`, `js/notify.js`, and `js/state.js` also hold user-facing words
  and error codes.
- Tests and browser checks assert English text in many places (`dom_smoke.js`,
  `test_logic.js`, `scripts/browser-check-ui.js`).
- The UI uses local pixel fonts (`Pixelify Sans`, `Silkscreen`), fixed pixel
  layouts, and a 320px minimum phone width. Many buttons and labels are short.
- Version numbers, save keys, and the `VRWC-...` score code format must not
  change with language.

## Recommended first language

**Spanish (neutral Latin American)** first.

Why: it has a large mobile game audience, uses the Latin alphabet, and has
shorter text than German or Russian on most labels. That makes it a good test
for the layout without adding a new script on day one.

Add Brazilian Portuguese next if the game grows in that market. Hold off on
right-to-left languages (Arabic, Hebrew) until the layout work in Phase 3 is
done.

## Phase 1 — String inventory and hook

1. Pick one key style, for example `raid.tap`, `leaderboard.empty`, and put
   English strings in `locales/en.json` (or a JS object if loaded by script tag
   for offline use).
2. Add a small `t(key, vars)` helper with a fallback to English. Missing keys
   return the English string and log a warning in tests, never a blank label.
3. Replace hardcoded text in `index.html` with elements that carry a
   `data-i18n` key, or set text from `t()` at boot. Keep button text and
   aria-labels separate keys where both exist.
4. Move `js/ui.js` dynamic strings to `t()`. Use placeholders instead of
   joining sentence pieces, for example `"Region {n}"`, so other languages can
   put the number in a different place.
5. Move `js/data.js` display text to locale files, but keep IDs and game
   numbers in `data.js`. Names, descriptions, legend rows, achievements, and
   What's New entries need keys.
6. Handle plurals with language rules (Spanish has one/other like English; add
   a plural helper now so later languages fit). Do not build plurals by
   appending `s`.
7. Keep server and cloud error strings keyed by the existing error codes, not
   by English text.
8. Keep share text and result cards localized too. The score code itself stays
   in the fixed `VRWC` format.

## Phase 2 — Checks and fallback

1. Add a test that every key used in the code exists in `en`, and that every
   `en` key is used or marked as intentionally shared.
2. Add a pseudo-locale check: wrap English in fake accents and add about 40%
   length. Open key screens at 320px and fail if buttons, tabs, or headings
   overflow or overlap.
3. Set the browser check to run one pass in English and one in the first new
   language. Prefer assertions on `data-*` attributes and IDs over exact
   English words where practical.
4. Check `textContent` safety: translated strings inserted with `innerHTML`
   must be escaped or inserted as text. Do not let translators inject HTML.
5. Keep dates in UTC for weekly keys. Only the display label should translate
   (`weekLabel` month names). Never translate the stored week key.

## Phase 3 — Layout, fonts, and input

1. Check glyph coverage of `Pixelify Sans` and `Silkscreen` for every target
   language (accented letters first, then Cyrillic or other scripts). Add a
   local fallback pixel-like font only if needed and include its licence.
2. Test long words and text expansion on the 320px screen, large text setting,
   HUD, tabs, Settings, Weekly Leaderboard, Icon Legend, Saga Chart, and Odin's
   Shrine. Allow wrapping in body text, not in short buttons.
3. Watch fixed-height chips, the challenge bar, tabs, and the board. Give
   buttons a minimum height and let text dictate layout where possible.
4. Keep the Mega Drive palette and flat pixel look. Do not ship machine
   translated strings in the store listing or in legal text.
5. For a later right-to-left pass: set `dir="rtl"` on the document, replace
   left/right spacing and positioning with logical properties where Android
   WebView supports them, mirror canvas layout cues only where needed, and
   check the Saga Chart trail and tab bar. Remember old WebView limits noted in
   README (no `inset`, no flex gap before Chromium 84).

## Phase 4 — Formats and content

1. Localize compact number formats (`K`, `M`, `B`, decimals, grouping) and keep
   the raw numbers readable. Do not let a translated suffix break sorting or
   save values.
2. Localize repeated names only if they are display-only. Village names are
   seeded for gameplay; they can stay as generated names or get locale name
   lists, but the seed and region/village order must stay the same for all
   players in the Weekly Challenge.
3. Translate store listing, release notes, privacy policy, and data safety
   answers separately from in-game strings.
4. Add a language picker in Settings: **System default** plus each available
   language. Save the choice in state settings and apply it at boot without
   breaking the existing save shape. Add a save migration if the field name
   changes later.
5. Store language choice outside the challenge save or copy it into challenge
   mode safely; the challenge run must not reset the player's language.
6. Keep the button that shows the score code and the share text working in
   every language. The code stays copyable and unchanged.

## Phase 5 — Rollout for the first language

1. Translate Spanish in a reviewable file diff; have a fluent speaker check
   game terms (Forge, Saga, Valhalla, Chieftain) for consistency.
2. Run logic tests, DOM checks, browser checks, and the 320px pseudo-locale
   pass.
3. Test on a real Android phone with system language set to Spanish and with
   the in-game picker set to English and back.
4. Do a light play pass to catch clipped text, mixed-language toasts, and
   awkward button labels.
5. Add the language to the Play listing and release notes. Do not claim full
   localization until all player-facing screens are covered.

## Main risks

- **Tests lock in English:** many checks match exact text. Plan to key them or
  update expected text with the locale file.
- **Tight pixel layout:** 320px phones and large text leave little room. Text
  expansion can break the HUD, tabs, challenge bar, and modal buttons.
- **Pixel fonts:** accents and non-Latin scripts may be missing glyphs or look
  wrong at small sizes.
- **Sentence joining:** strings built from pieces will not translate cleanly.
  Use full sentences with placeholders.
- **Dates and score codes:** week keys and `VRWC` codes must stay stable and
  UTC-based; do not localize them.
- **Dynamic content:** share cards, toasts, legends, and seeded village names
  are easy to miss.
- **Old Android WebView:** keep fallbacks for older Chromium versions and test
  RTL later on a real device.
- **Scope:** translating every string at once is large. Start with the main
  play screens and Weekly Leaderboard/Icon Legend, then finish secondary
  windows before shipping the language.
