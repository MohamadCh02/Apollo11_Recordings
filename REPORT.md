# Apollo 11 Audio Mission Log — Technical Report

## 1. What I Added Beyond the Core (and Why)

Beyond browsing the 103 tapes, playing/scrubbing long audio, and persisting annotations, I added three capabilities designed around real archival research workflows:

- **Synchronized NASA Transcript Panel (GET ↔ Tape Clock):** Scrubbing blindly through multi-hour reels makes locating specific exchanges slow. I wrote a parser (`scripts/fetch-transcript.mjs`) for NASA's Apollo 11 Air-to-Ground Technical Transcript and built a searchable panel supporting keyword, speaker (`CDR`, `CC`, `LMP`), and Ground Elapsed Time (`DD:HH:MM:SS`) queries. Because individual Archive.org tapes start at different mission times, each tape has an editable `Tape Start GET` offset (saved in `localStorage`) and a **Sync** button that aligns any line to the current playhead. Users can click lines to jump or click **Mark** to prefill an annotation directly from a quote.
- **Stateless URL Deep-Linking ("Share Moment"):** Both the transport bar and every saved mark card generate query-parameter links (`?recording=<id>&t=<sec>&end=<sec>`). Opening a link automatically selects that recording, seeks to `t`, and highlights the shared passage in green—enabling collaboration with zero extra backend tables or server-side audio slicing.
- **Full Precomputed Peak Coverage & Overview Minimap:** Waiting for the browser to download and decode a 200+ MB MP3 before showing a waveform degrades navigation. Precomputing `.peaks.json` files for all 103 tapes and pairing them with a WaveSurfer minimap gives instant visual orientation and smooth zooming across every recording in the archive.

I prioritized these over cosmetic extras because together they turn raw multi-hour MP3s into an indexed, navigable, and shareable research workspace.

## 2. What I Decided Not to Build (and Why)

- **Automatic Silence Skipping:** Scanning precomputed `.peaks.json` arrays to jump over dead air is straightforward in theory, but 1969 NASA analog reels carry a constant, fluctuating noise floor (tape hiss, static, and radio squelch). A fixed amplitude threshold either fails to skip silence or cuts off quiet astronaut speech. Doing this reliably requires adaptive noise-floor calibration or Voice Activity Detection (VAD), which risked introducing playback glitches before the deadline.
- **Server-Side Audio Clipping (FFmpeg) & User Accounts:** Exporting trimmed MP3 snippets or adding authentication would introduce heavy runtime dependencies and deployment complexity. URL deep-linking solves sharing cleanly while preserving surrounding mission context.
- **Committing Raw MP3 Audio Files to Git:** Archival MP3s are hundreds of megabytes each (tens of gigabytes across 103 tapes, far exceeding GitHub's limits). Instead, I committed the lightweight `.peaks.json` files for all 103 tapes alongside `recordings.json` so every recording gets an instant waveform while the audio streams remotely from Internet Archive.
- **Heavy Frontend Frameworks (Redux, Tailwind, UI Libraries):** Centralizing state and WaveSurfer refs in `App.jsx` with focused presentation components and plain CSS avoided unnecessary build complexity and kept the codebase concise and easy to inspect.

## 3. Technical Decisions (and Why)

- **Hybrid Local/Remote Streaming with Precomputed Peaks:** On tape selection, the client loads the tape's precomputed `/peaks/<id>.peaks.json` file and checks `/audio/<filename>` with a `HEAD` request. When no local MP3 exists (the default on a fresh clone), it streams directly from Internet Archive's `audioUrl` using WaveSurfer's HTML5 `<audio>` backend. Because peaks are precomputed for all 103 tapes, the browser never has to download and decode a full MP3 into memory—playback and seeking rely strictly on HTTP `206 Partial Content` byte-range requests.
- **Express 5 + Built-In `node:sqlite`:** Using Node's native SQLite module removes native-addon compilation issues across platforms (such as `better-sqlite3` build failures on Windows), requires zero external database setup for reviewers, and provides durable REST persistence (`GET`, `POST`, `DELETE /api/marks`).
- **Dynamic GET Offset Calculation (`tapeSec = entry.getSec - baseGetSec`):** Rather than hardcoding alignments across 103 inconsistently named reels, computing tape timestamps dynamically from a per-tape start GET lets the full mission transcript work on every recording.
- **Resilient Media Ingestion Script:** After encountering mid-download connection resets (`UND_ERR_SOCKET`) on ~265 MB Archive.org files, I updated `scripts/fetch-recordings.mjs` to check `size > 0`, stream to `.part` temporary files, send a `User-Agent` header, and retry with backoff before atomically renaming.
- **Pragmatic Component Split:** I extracted time conversion helpers (`utils/time.js`) and UI panels (`RecordingSidebar`, `MarkForm`, `TranscriptPanel`, `MarksSidebar`) while keeping WaveSurfer and Regions lifecycle management inside `App.jsx` to avoid audio teardown race conditions on re-renders.

## 4. How I Checked That It Works on a Three-Hour Recording

1. Listed the longest files in the Archive.org collection via `node scripts/fetch-recordings.mjs --list` and selected a ~3-hour recording: **`164-AAA.mp3 (03:11:07)`**.
2. Ran the app from a clean clone with no local MP3s in `client/public/audio/`, opened Firefox DevTools (**Network** tab with cache disabled), and confirmed the precomputed `.peaks.json` waveform rendered immediately while audio streamed from `archive.org` via HTTP `206 Partial Content` byte-range requests (~50–100 kB chunks rather than downloading the full file upfront).
3. Verified playback startup, scrubbed past the 2-hour and 3-hour marks (observing ~1.5–2 seconds of seek/buffering latency consistent with Archive.org's remote byte-range response times, after which playback resumed smoothly), adjusted waveform zoom, dragged a passage region, saved a mark to SQLite, and reloaded the page to confirm persistence.
4. Clicked **Share** on the saved mark, pasted the `?recording=...&t=...&end=...` URL into a new browser tab, and confirmed the app auto-selected `164-AAA.mp3`, jumped to the exact timestamp, and rendered the highlighted passage region.

## 5. What I Would Do Next

- **Adaptive Silence Skipping:** Combine rolling RMS energy estimation or a lightweight WebAssembly VAD model with the peak data to skip dead air cleanly without clipping quiet voices through 1969 tape hiss.
- **Annotation Export & Automated Testing:** Add JSON/CSV export for saved marks (so researchers can pull annotated mission logs into external tools) alongside unit tests for GET timestamp conversion (`utils/time.js`) and integration tests for the `/api/marks` SQLite endpoints.
- **Public Deployment & Mark-ID Sharing:** Host the app and database on a public domain so share links work across machines and can resolve persistent database mark IDs (`?mark=<id>`).
- **Power-User Workflow & Presets:** Add keyboard shuttle controls (`Space`, `J/K/L`, `M` to drop a mark), inline mark editing, and pre-calibrated default GET offsets for major mission milestones (Liftoff, Powered Descent, EVA, Splashdown).

## 6. AI Tools Used

- **Google Gemini:** Used as a development and architecture partner for refactoring `App.jsx` into modular components, crafting the dark CSS theme, troubleshooting WaveSurfer.js and Internet Archive streaming/socket errors, writing retry logic for the download script, and drafting documentation. Every line of code and statement in this report was reviewed, tested locally, and verified by me.
