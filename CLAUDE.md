# Ritmo web

> **Read `RITMO.md` first.** It maps where every part of Ritmo lives (Mac app,
> this web app, the website, the demos, the tools) and sets the rules: one home
> per session, never create a new folder or location without asking, anything
> git doesn't track is disposable, and update its "Now" section at the end of
> every session.

Ritmo is a new shell over the Groove Scribe engine (drum-groove notation
editor). The engine (notation, MIDI, URL encoding) is considered **perfect and
must not be rewritten** — all work is UI/UX. Primary real-world use: build a
groove → copy the notation to clipboard → paste into Figma.

## Layout (no build step)

- `index.html` — markup only.
- `app/styles.css` — all styles. Icons are Lucide, drawn by aa-controls' `icons.js`
  (`<i data-icon="name">`, `data-icon-fill` only for play/pause; sized by font-size, line = `--aa-icon-stroke`); in JS use `ico(name)`
  (layouts.js), which maps Ritmo's few own names (groove, practice, toms…) to Lucide ones.
- `app/*.js` — classic scripts sharing one global scope, loaded in order:
  `state` → `glyphs` → `notation` → `audio` → `uisound` → `practice` → `mixer` → `permutations` → `grid` → `controls` →
  `library` → `export` → `midi` → `video` → `onboarding` → `layouts` → `practicemode` → `about` → `main` (`main` calls `init()`). Top-level code in a
  file may only use things from earlier files; functions can call anything.
  New top-level names must not clash with the engine's globals.
- `engine/` — Groove Scribe's `groove_utils.js`, `abc2svg-1.js`, `jsmidgen.js`,
  byte-for-byte. `samples/` — the 17 OGG drum samples Ritmo plays.
- The original Groove Scribe app (`legacy.html`, MIDI.js, etc.) was removed on
  2026-11-29; it's in git history before commit `8f0f86b`.

## Path B architecture (ritmo-engine)

Ritmo keeps its own shell / grid / toolbar / state / Tone.js sequencer, but
**delegates notation, sound, and export to the engine** (`engine/groove_utils.js`,
loaded untouched alongside `abc2svg-1.js` + `jsmidgen.js`). Bridge points:

- **Notation** (`app/notation.js`): `stateToGrooveUrl()` maps Ritmo's pattern → a Groove Scribe URL
  string, then `GU.getGrooveDataFromUrlString()` → `GU.createABCFromGrooveData()`
  → `GU.renderABCtoSVG().svg` into `#notArea`. Every render goes through `staffLines()`, which
  ends in `musicGlyphs()`: the engine's box clef and bold-serif time signatures become Bravura
  outlines (`app/glyphs.js`, loaded before notation.js; paths, not a webfont, so copy/print/Figma match). Note-letter map mirrors the
  engine's `tablatureToABCNotationPerNote` (groove_utils.js:548).
- **Audio** (`app/audio.js`): real Groove Scribe drum samples (`samples/`)
  loaded into `Tone.Players`, triggered by Ritmo's sequencer (`SAMPLE_FILES`). Drums run through
  `buildFx()` (EQ, saturation, reverb; Mixer › Sound presets, `SOUND_PRESETS`, Default = no effects); the click skips it.
- **Interface sounds** (`app/uisound.js`): a quiet click on presses, Kenney's Interface Sounds (CC0) in
  `samples/ui/`. One capture-phase `click` listener on window picks the sound after the app updates
  (grid note on/off, switch on/off, popover open, any other button); Play, sliders, text fields and
  keyboard presses stay silent. Own AudioContext, not the Tone graph or mixer. Settings › Interface
  sounds On / Off (`ritmo.uiSound`, '0' = off).
- **Playhead**: reuses the engine's `highlightNoteInABCSVGByIndex()` +
  `#abcNoteNum_<uid>_<N>` rects; `onStep` highlights `#sounding-steps-so-far`.
- **Export** (`app/export.js`): copy-PNG rasterizes the engine SVG to the clipboard.
- **MIDI** (`app/midi.js`): the Export MIDI dialog (Share › Export MIDI…): this section or the
  whole song, repeats, click track, drum map (GM or custom, `localStorage` `ritmo.midi`). Notes
  come from the engine's `GU.MIDI_from_HH_Snare_Kick_Arrays`, one measure at a time like
  `create_MIDIURLFromGrooveData`; Ritmo adds tempo/time-sig/marker events per section and
  remaps note numbers on a wrapped `Midi.Track`.
- **Divisions**: `spm/spb` derive from `GU.calc_notes_per_measure` (triplets +
  time sigs accurate); toolbar Subdivision popover = note value × Straight/Triplets.
- **Controls**: tempo/time-sig/subdivision/metronome live in **toolbar popovers**
  (`.tb-ctrl > [data-pop] + .pop`, `wirePopovers()/syncControls()`), not the sidebar.
- **Permutations** (4/4 only, `app/permutations.js`; practiced in practice mode, never switched on in the editor): Ritmo's own port of the
  legacy generator (`groove_writer.js:1631–2330`, in git history). `permSheet()` builds one section
  per ticked group from measure 1; notation via `GU.get_top_ABC_BoilerPlate` +
  `GU.create_ABC_from_snare_HH_kick_arrays`, MIDI via `GU.MIDI_from_HH_Snare_Kick_Arrays`.
  Playback goes through `buildPlayModel()` (`PM`): the grid normally, or the
  whole sheet at full resolution (32nds / 32nd triplets) when permutations are on.
- **Playback never changes mode** — Arturo edits while it loops (he rejected
  auto-switching to View). The notation is its own scroll area (`#notWrap`)
  and follows the playing line via `followNotation()`; the grid never auto-scrolls.
- **Toolbar** (one design at every width): Play · BPM · "4/4 · 1/16" (`#pop-groove`,
  which `wireGrooveControls()` fills with the time-signature/subdivision/metronome
  controls) · Copy · ⋯ (`#pop-tools`: stickings/permutations/toms/clear; those
  popovers get a ‹ Back button). Centered in the top bar on desktop, a fixed
  bottom bar at ≤900px. No Edit/View switch: the "Hide grid" tab on the dock
  folds the grid away (`setGridHidden()`, no re-render, so the staff doesn't move).
  In Studio (the default layout) the grid has its own toolbar instead
  (`gridExtras()` in `app/layouts.js`), in groups: fold | undo · redo ···
  Stickings · Toms · Sections ··· Clear. Sections shows/hides the whole
  row of section cards under the grid (`ritmo.songOff`); each card has its own ⋯
  (Rename, Duplicate, Clear notes, Move, Delete), and a click on the picked card's
  name renames it. Metronome is one icon in the top playbar, like Playback: it opens a popover with on/off,
  rate, sound, accent and volume (it runs the whole song, not just the grid). Groove · Sheet is a two-icon switch at the playbar's left end. On phones the playbar is ☰ · Play · − BPM + · ⋯ (`phoneMore()`), the rest opens from ⋯ (Sheet view is an On/Off row there).
  Settings (gear) is one small modal (`buildSettings()`): appearance, plus Staff lines 5 / 3 / 1
  (`ritmo.staff`; `staffLines()` in notation.js redraws the engine's 5-line staff in the SVG, notes don't move;
  1 line = one instrument: the grid shows only the snare row and `shownPattern()` drops the other voices from
  notation, playback and MIDI without deleting them) and section names. Its footer has "About Ritmo"
  (`app/about.js`): RITMO in ASCII block letters that decode out of noise, then hop and shine in the accent color on a loop, "Made by Arturo Liranzo" + liranzo.art,
  and Acknowledgements (Lou Montulli and Mike Johnston for Groove Scribe; also abc2svg, jsmidgen, Tone.js, Lucide). No background box.
  Corners: one radius token, `--r` (6px); the notation `.sheet` keeps 4px.
  Popovers and menus call `keepInView()` so they never leave the screen.
- **Theme**: chrome colors are CSS variables on `:root`; `:root[data-theme="dark"]`
  swaps them. An inline `<head>` script sets `data-theme` before first paint;
  `wireTheme()` (controls.js) runs the ⋯ menu's System / Light / Dark. The
  `.sheet` stays `#fff` in both themes — never theme the notation.
  On top: Settings › Theme (Neutral / Warm / Slate / Contrast, `data-palette`, `ritmo.palette`)
  and Accent (Mono / Blue / Green / Orange / Violet / Pink, `data-accent`, `ritmo.accent`), both
  set by the same `<head>` script; the defaults are no attribute. CSS at the end of styles.css.
- **Playback** (`app/practice.js`): in the editor Play just loops what's on the grid (no count-in, loop
  range, trainer or permutations there since 2026-12-20; `PR` is forced plain in `layoutE()`). The sidebar
  is Groove + Library. All practice lives in practice mode (below).
- **Practice mode** (`app/practicemode.js`, after Arturo's Ritmo Transport prototype, drawn with Ritmo's own parts):
  the playbar's screen-with-play icon (or P / F; phones: ⋯ › Practice mode) opens the song full screen (real full screen where
  allowed; leaving it exits) on white paper in every theme. Every pass of every section is written out in playing order
  (Chorus ×2 = "Chorus 1 of 2", "Chorus 2 of 2"; Arturo 2026-12-19, replacing the earlier |: :| version), each pass under
  Ritmo's outlined section label (filled when live). Settings › Direction: Down (default; each pass starts a line, lines of
  N measures, the page moves up a line at a time) or Sideways (one row, the live measure at the left reading position, the
  row slides, the live label rides along); Measures 1–4 = measures per line (default: 1 going down, so no line ends half empty (Arturo); 2 sideways, 1 on phones). Looping back jumps.
  While playing the rest dims to a third, the count-in is a huge accent number, and the top bar (title, key hints, ghost
  Settings and Exit icons) and the floating transport (soft circle Play, − BPM +, Tap) fade after 2.5s. Settings
  also has Count-in (the editor's `PR.countIn`), Click (`setMetOn`), Stickings, Dim other parts, Hide controls (`ritmo.pmo`).
  Own `Tone.Part` over the song, per-section tempo/meter; ↑ ↓ practice tempo (not saved), ← → start point (only while
  stopped), M click, Space, Esc.
  **Practice panel** (its sliders icon; Arturo 2026-12-20): slides in over the music from the right (a bottom sheet on
  phones; nothing under it moves, a click on the music closes it), the design system's `aa-tabs` over `aa-collapse`.
  Practice tab: Groove · Song (only with 2+ sections) · Permutations, then Loop (from/to over the playing order,
  repeat ∞/2/4/8) and Speed trainer (on/off in their headers); Permutations adds its options. Settings tab: Count-in
  and click, Mixer, View. Saved in `PMO_P` (`ritmo.pmo`). The permutation options (`#permBody`) and the mixer are the
  editor's own DOM, moved in while open (`pmoAdopt()`). Permutations are built from measure 1 (`pmoPermBars()`) and
  never change the groove. A line cut by the bottom edge stays hidden until the page reaches it.
- **Edits while playing** go through `recreateSeq()`, which hands over to the new
  sequence on the next step at the same spot in the bar — never restart from 0.
- **Layout**: the grid is ALWAYS one line (all measures side by side) and
  scrolls sideways inside `.grid-wrap`, with sticky row labels — never stack
  it (Arturo rejected a stacked phone grid). The notation DOES stack (the sheet
  is at most 800px wide, so in practice 1 measure per line). On desktop the staff lines up with the grid
  (`gridGeom()`/`alignNotation()`: starts at the first cell, measure width =
  grid measure width); on a phone it fills the screen width. Long-press a
  cell = articulation menu.

**Do not edit the engine JS** (`engine/`) — the whole premise is a new shell
over the proven engine.

## Running / previewing

- Preview server: `python3 -m http.server 8765` (see `.claude/launch.json`).
- Ritmo: **http://localhost:8765/** (must be served over HTTP; `file://` breaks).
- **Playback playhead & popover animations need a *visible* browser tab** — the
  automated preview runs the tab backgrounded, where `requestAnimationFrame`
  (and thus `Tone.Draw`/`onStep`) is paused. Verify animation in a real tab.

## Conventions

- **No all-caps UI copy** — Title/sentence case only.
- `gh` CLI is not installed — push branches and open PRs via the GitHub web URL.

## Where the running plan lives

Session-to-session state (decisions, todos, next steps) is in Claude memory:
`memory/project_ui_refactor_plan.md` (+ `feedback_no_all_caps.md`).
