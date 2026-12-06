# Apollo 11 Audio Mission Log

A web application for browsing, streaming, annotating, and navigating all 103 archival Apollo 11 mission audio recordings from the Internet Archive, paired with synchronized NASA Air-to-Ground transcripts and persistent SQLite marks.

## Quick Start

**Prerequisite:** Node.js **v22.5+** (required for Node's built-in `node:sqlite` module).

Install dependencies (automatically installs root, `server/`, and `client/` packages):

```bash
npm install
```

Start both the backend API and React frontend with one command:

```bash
npm start
```

Open `http://localhost:5173`.

> **No local `.mp3` files are required.** When `client/public/audio/` is empty, the app renders precomputed `.peaks.json` waveforms immediately across all 103 tapes while streaming audio directly from Internet Archive via HTTP byte-range requests (`206 Partial Content`).

## Features

- **Full 103-Tape Catalog:** Browse and filter all Apollo 11 MP3 recordings with duration metadata (`client/public/recordings.json`).
- **Instant Waveform & Minimap Navigation:** Interactive WaveSurfer.js timeline backed by precomputed `.peaks.json` files for all 103 tapes, with zoom controls (`px/s`), an overview minimap, and drag-to-select passages.
- **Persistent Point & Passage Marks:** Click any timestamp or drag across the waveform to save titled marks and notes in SQLite via a Node/Express REST API (`/api/marks`).
- **NASA Transcript Sync (GET ↔ Tape Clock):** Search the parsed Apollo 11 Air-to-Ground transcript by keyword, speaker (`CDR`, `CC`, `LMP`), or Ground Elapsed Time (`DD:HH:MM:SS`). Align any tape's start GET to the playhead with **Sync**, click lines to seek, or prefill a mark directly from a quote.
- **Share Moment (URL Deep-Linking):** Copy shareable URLs (`?recording=<id>&t=<sec>&end=<sec>`) from the playhead, active selection, or any saved mark. Opening a link loads that tape, seeks to `t`, and highlights the passage if `end` is provided.

## Tech Stack

- **Frontend:** React, Vite, WaveSurfer.js (`Minimap` and `Regions` plugins)
- **Backend:** Node.js, Express 5, built-in `node:sqlite`
- **Data Scripts:** Node.js scripts for Internet Archive catalog indexing, resilient MP3 downloads, waveform peak generation, and NASA transcript parsing

## Project Structure

```text
├── package.json                                # Root postinstall + one-command start
├── client/
│   ├── public/
│   │   ├── apollo-icon.svg                     # Custom app favicon
│   │   ├── recordings.json                     # Full 103-tape catalog & Archive.org URLs
│   │   ├── peaks/                              # Precomputed .peaks.json files (all 103 tapes)
│   │   └── transcripts/mission-transcript.json # Parsed NASA Air-to-Ground transcript
│   └── src/
│       ├── App.jsx                             # WaveSurfer lifecycle, state & URL routing
│       ├── App.css                             # Dark mission-control UI styling
│       ├── index.css                           # Theme variables & base layout styles
│       ├── components/
│       │   ├── RecordingSidebar.jsx            # Tape filter & catalog list
│       │   ├── MarkForm.jsx                    # Point & passage annotation form
│       │   ├── TranscriptPanel.jsx             # GET alignment, search & click-to-seek
│       │   └── MarksSidebar.jsx                # Saved marks (Jump / Share / Delete)
│       └── utils/time.js                       # Tape clock & GET conversion helpers
├── server/                                     # Express REST API + SQLite persistence
├── scripts/                                    # Archive catalog, download & transcript scripts
└── REPORT.md                                   # Architecture, trade-offs & 3-hour tape verification
```

## Optional Data Pipeline Scripts

The full 103-tape catalog, parsed transcript, and all 103 precomputed `.peaks.json` waveform files are already committed to the repository, so these scripts are not needed to run the app:

```bash
node scripts/fetch-recordings.mjs --list   # List the longest recordings in the Archive.org collection
node scripts/fetch-recordings.mjs          # Refresh recordings.json & download selected MP3s locally
node scripts/fetch-transcript.mjs          # Re-parse NASA transcript into mission-transcript.json
```

## Technical Report

See [`REPORT.md`](./REPORT.md) for scope decisions, technical trade-offs, verification on a three-hour recording, and planned next steps.
