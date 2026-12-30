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
  `library` → `export` → `midi` → `video` → `trim` → `onboarding` → `layouts` → `record` → `practicemode` → `transcribe` → `about` → `howto` → `learn` → `main` (`main` calls `init()`). Top-level code in a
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
  `staffLines()` starts with `levelBeams()`: every beam on a staff line sits at one height (the engine sets each beat's
  beam by its stems, so filling a beat dropped it); stems, accents and tuplet numbers follow, noteheads don't move.
- **Audio** (`app/audio.js`): real Groove Scribe drum samples (`samples/`)
  loaded into `Tone.Players`, triggered by Ritmo's sequencer (`SAMPLE_FILES`). Drums run through
  `buildFx()` (EQ, saturation, reverb; Mixer › Sound presets, `SOUND_PRESETS`, Default = no effects); the click skips it.
- **Interface sounds** (`app/uisound.js`): one quiet click everywhere (Art 2026-12-21: "the sound when I hide the grid"):
  Kenney's click_003 (Interface Sounds, CC0, `samples/ui/tap.wav`) at 0.9 speed, 0.8 volume. One capture-phase `click`
  listener on window plays it for any button, cell, switch, menu item or tab after the app updates; Play, sliders, text
  fields and keyboard presses stay silent. Own AudioContext, not the Tone graph or mixer. Settings › Interface
  sounds On / Off (`ritmo.uiSound`, '0' = off).
- **Playhead**: reuses the engine's `highlightNoteInABCSVGByIndex()` +
  `#abcNoteNum_<uid>_<N>` rects; `onStep` highlights `#sounding-steps-so-far`.
- **Export** (`app/export.js`): copy-PNG rasterizes the engine SVG to the clipboard.
- **MIDI** (`app/midi.js`): the Export MIDI dialog (Share › Export MIDI…): repeats, click track, drum map (GM or custom, `localStorage` `ritmo.midi`). Notes
  come from the engine's `GU.MIDI_from_HH_Snare_Kick_Arrays`, one measure at a time like
  `create_MIDIURLFromGrooveData`; Ritmo adds tempo/time-sig events and
  remaps note numbers on a wrapped `Midi.Track`.
- **Export audio** (`app/trim.js`, 2026-12-23): Share › Export audio… saves a WAV. `renderGroove()` plays the groove through the real players, mixer,
  Sound preset and swing in `Tone.Offline`; `makeTrimmer()` is the waveform with two handles that land on beats. Importing audio and MIDI was
  built and left out (Arturo: "let's just export"). MIDI export carries tick remainders over (`mappedTrack()`): the engine's triplet bars came out 6% short.
- **Record video** (`app/video.js`): frames are drawn on a canvas (`vidScene()`), sound rendered offline, WebCodecs → MP4. Background (`VID.bg`):
  the app's light / dark, a color, or a picture (`VID_IMG`, kept only while the page is open); text picks black or white by contrast (`vidTone()`) and
  the grid gets a white panel. Show chips (`VID_SHOW`): title, author, tempo, time signature (also off the staff, `M:none`), subdivision, grid, beat numbers, Ritmo.
  Size (`VID.size`): Large (default) shows one bar at a time, on one staff line or two (`vidPages()`, `splitBars()`; whichever comes out bigger, the grid splits
  with it on vertical); Regular shows every bar. Vertical stays inside `VID_SAFE`, clear of the Reels / TikTok / Shorts buttons. Sound = `renderGroove()` (trim.js).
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
- **Layout** (`app/layouts.js`, 2026-12-20; Arturo removed sections and the sidebar): no
  sections, no Groove · Sheet switch, no sidebar. **The sheet is the grid** (`wireSheet()`, Arturo 2026-12-21: "the grid represents what is on the
  sheet"): the paper shows exactly the grid's measures, "+ Add measure" under the music = the grid's +. Settings ›
  Grooves: One grid (default) or Several (`ritmo.grooves`): a picker in the paper's top-left corner ("Groove 2 of 3",
  `grooveMenu()`) switches / adds / duplicates / deletes grooves, ONE AT A TIME on the paper (`SHEET` = {parts, cur} in
  `ritmo.sheet`); tempo, title, author are the piece's; Play, practice mode and Copy image use the groove on the grid. Title and author are text fields at the
  top of the paper (`sheetMeta()`, placeholders show on hover); the engine draws them only into exports (`NOTE_META`,
  `combinedNotationSVG()` re-renders with them). Top bar: Ritmo (no title in the bar) … Share (Copy image first, then Print, SVG, MIDI, audio, video;
  a toast says "Image copied") · one menu (`deskMenu()`, Arturo 2026-12-30: too many icons): Practice mode, Transcribe a song, Library (`#pop-lib`), Learn, Settings. New features go in this menu, not in the bar. On desktop the transport sits in the top bar, centered between Ritmo and the icons (Arturo picked "option C"):
  Play · Record · − BPM + · Tap | Metronome · Mixer. On phones it is a bar at the bottom (`.ly-bottom`, thumb reach;
  `placeTransport()` moves it on a matchMedia change); phones drop Tap; Library, Practice mode, Stickings and Toms go under ⋯ (`phoneMore()`).
  On desktop every bar's content sits in the sheet's 728px column, centered (`--col`; Arturo: no buttons at the window edges). All three bars share one
  grid (`--bar-x` inset, `--bar-b` button size, `--bar-gap`) so their first and last buttons line up. The grid has its own toolbar (`gridExtras()`): fold | Grid · Pads | undo · redo | "4/4"
  (`#pop-groove`: beats, note value) · "1/16" (`#pop-feel`: grid, feel, swing; Arturo: no dot between them) |
  Stickings · Toms ··· Clear. The groove on the grid is saved as you edit (`ritmo.groove`; on first load it
  takes the open section of the old `ritmo.song`).
  Settings (gear) is one small modal (`buildSettings()`), iPhone style (Arturo 2026-12-21): rows with an icon each (one size, one color), a close X top right (no Done), no dividers;
  a pick-one shows its value + up-down chevrons over an invisible native select, on/off is an `aa-switch`, a row that opens
  a screen ends in a right chevron (Theme: palette + accent; About, which has ‹ Settings and X). Appearance, Theme, Staff lines 5 / 3 / 1
  (`ritmo.staff`; `staffLines()` in notation.js redraws the engine's 5-line staff in the SVG, notes don't move;
  1 line = one instrument: the grid shows only the snare row and `shownPattern()` drops the other voices from
  notation, playback and MIDI without deleting them) and interface sounds. Its footer has "About"
  (`app/about.js`): RITMO in ASCII block letters that decode out of noise, then hop and shine in the accent color on a loop, "Made by Arturo Liranzo" + liranzo.art,
  and Acknowledgements (Lou Montulli and Mike Johnston for Groove Scribe; also abc2svg, jsmidgen, Tone.js, Lucide). No background box.
  **Learn** (`app/learn.js`, redone 2026-12-30; Arturo: "so many features that I've lost track"): in the menu (phones: ⋯) and in Settings above About. A full page over
  the app, centered column, a Back button and no side navigation. It shows instead of telling (Arturo: "so much text… need to be instructional"): eight animated
  how-tos (`learnHowtos()`; the pictures are `HOWTO` in `app/howto.js`, a pointer acting it out on Ritmo's own cells, one at a time; still under reduced motion) with one
  line each, then every feature folded in groups (`learnFeatures()`: what to do, and
  where it is in a few words with the app's icons). Nothing jumps into the app (Arturo: "very janky") except Take the tour: a click on a how-to plays it in place (`htTurns()`). Keyboard shortcuts (`LEARN_KEYS`) are hidden on touch screens. **A new or moved feature needs its row there too**; no descriptions on the page.
  Corners: one radius token, `--r` (6px); the notation `.sheet` keeps 4px.
  Popovers and menus call `keepInView()` so they never leave the screen.
- **Theme**: chrome colors are CSS variables on `:root`; `:root[data-theme="dark"]`
  swaps them. An inline `<head>` script sets `data-theme` before first paint;
  `wireTheme()` (controls.js) runs the ⋯ menu's System / Light / Dark. The
  `.sheet` stays `#fff` in both themes — never theme the notation.
  On top: Settings › Theme (Neutral / Warm / Slate / Contrast, `data-palette`, `ritmo.palette`)
  and Accent (Mono / Blue / Green / Orange / Violet / Pink, `data-accent`, `ritmo.accent`), both
  set by the same `<head>` script; the defaults are no attribute. CSS at the end of styles.css.
- **Playback** (`app/practice.js`): in the editor Play just loops what's on the grid, or the measures you loop by clicking their names (no count-in, loop
  range, trainer or permutations there since 2026-12-20; `PR` is forced plain in `buildTopbar()`). All
  practice lives in practice mode (below).
- **Practice mode** (`app/practicemode.js`, after Arturo's Ritmo Transport prototype, drawn with Ritmo's own parts):
  the menu's Practice mode (or P / F; phones: ⋯ › Practice mode) opens the groove full screen (real full screen where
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
  Practice tab: Groove · Permutations, then Loop (from/to over the playing order,
  repeat ∞/2/4/8) and Speed trainer (on/off in their headers); Permutations adds its options. Settings tab: Count-in
  and click, Mixer, View. Saved in `PMO_P` (`ritmo.pmo`). The permutation options (`#permBody`) and the mixer are the
  editor's own DOM, moved in while open (`pmoAdopt()`). Permutations are built from measure 1 (`pmoPermBars()`) and
  never change the groove. A line cut by the bottom edge stays hidden until the page reaches it.
- **Onboarding** (`app/onboarding.js`, redone 2026-12-24): a welcome card, then six steps on the real controls: write, feel, hear, play it in, practice, share
  (`obSteps()`; phones get their own wording and point at the ⋯ menu). A step lights several separate spots (`spots`), never one box around controls that sit apart;
  `live` spots work during the tour (grid, Play and tempo, pads), the rest of the app waits. Shown once (`ritmo.onboarded`); again from Settings › Learn › Take the tour
  or `?onboarding`. When a control moves or a feature is added, update `obSteps()` too: selectors that match nothing are skipped silently.
- **Record** (`app/record.js`, 2026-12-22): a round Record button right beside Play, on every screen (`#playBtn` + `.rec-b`); from the grid it opens
  the pads. Pads = the design system's `.aa-pads` (`music.css`), played by pointer or keys (W E R / S D F, U I O / J K L). Record (Enter): count-in, the
  measures loop, each hit goes to the nearest step (`recTarget()` compares it with the exact times the sequencer reports through `recStep()`, minus
  the output latency) on top of what's there. A hit is timed by its touch's own timestamp (`recNow()`), never by when the handler ran: a busy phone
  handles touches up to 300 ms late. `recBias()` takes off how early or late the player always is. The grid follows the playing (`recFeel()`): 16ths on an
  1/8 grid or triplets switch it and the take is placed again, unless notes already there wouldn't fit. Every loop is one undo step. The click is on only while recording (`recMet()`); count-in is a switch in the
  metronome popover (`ritmo.rec`); the count shows in the Record button and big over the timeline.
  Grid · Pads share ONE toolbar and only what's under it changes (Arturo: "so many buttons", switching was confusing; he picked pads in the grid's
  place over a side panel). While recording, Start over (Backspace) takes Clear's place. Above the pads is the timeline (`recStrip()`).
  **One loop for both views**: click a measure's name (over the timeline or over the grid, `recPill()`) to loop it, again for all; drag / shift-click for
  several. What loops is what plays, records and gets cleared (`REC.sel` drives `PR.from/to`). Drag over the timeline to scrub (`REC.pos`; Play starts
  there, a take on that measure's downbeat). + adds an empty measure and loops it.
- **Transcribe a song** (`app/transcribe.js`, 2026-12-29): the menu's Transcribe a song (phones: ⋯) opens a strip over the paper. Open an audio or video file, tag
  where each groove (G) and fill (F) starts, and write each part on the grid by hand (no automatic transcription). `TX.song` = {bpm, tags: [{t, p: part id or null = no
  drums, auto: a groove that came back after a fill}], parts: [{k: 'g'|'f', nm, g}]}; a tag runs until the next one, `txSecs()` works out the bars. Tags land on bar lines
  walked from the tag before, leaning to the drum hits (`txWalk()`), so songs that drift stay lined up. The grid and paper show the picked part; the editor's own groove is
  put away (`TX.keep`) and comes back on close. While open, `togglePlay()`, `saveGrooveSoon()`, `undo()` and `setBpm()` go to its own versions. Own player: the recording
  plus the written drums on one clock (`txFeed()`), 50 / 75% speed at the same pitch (`stretchBuf()`). Full sheet = `txChart()` → `pmoBarSvg()` bar by bar, with repeats.
  Tempo: `txListen()` + `txTempo()` (kick and snare on the bar decide between a tempo, its half and its double; weights fitted on real drummers); Tap along or typing goes to the recording's exact tempo nearby (`txNear()`).
  Songs are kept in IndexedDB (`ritmo` › `kv`, `tx:` / `txa:`).
- **Pause** (Arturo 2026-12-30): Space / Play pauses and goes on from the same spot everywhere (`paused` in audio.js, `REC.pos` with the pads open, `TX.pos` while transcribing);
  Enter = back to the start (`goStart()`; with the pads open Enter records). No button for it (Arturo tried one and dropped it). `seqGo()` starts the transport equally far into its beat so swing stays right.
- **Edits while playing** go through `recreateSeq()`, which hands over to the new
  sequence on the next step at the same spot in the bar — never restart from 0.
- **Layout**: the grid is ALWAYS one line (all measures side by side) and
  scrolls sideways inside `.grid-wrap`, with sticky row labels — never stack
  it (Arturo rejected a stacked phone grid). The notation DOES stack (the sheet
  is at most 800px wide, so in practice 1 measure per line). On desktop the staff lines up with the grid
  (`gridGeom()`/`alignNotation()`: starts at the first cell, measure width =
  grid measure width); on a phone it fills the screen width. A click turns a note
  on or off on every row (Arturo 2026-12-24: the snare no longer cycles); right-click / long-press a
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
