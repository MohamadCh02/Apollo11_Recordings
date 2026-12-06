import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { finished } from 'node:stream/promises';

const METADATA_URL = 'https://archive.org/metadata/Apollo11Audio';
const DOWNLOAD_BASE = 'https://archive.org/download/Apollo11Audio';
const AUDIO_DIR = path.resolve('client/public/audio');
const CATALOG_PATH = path.resolve('client/public/recordings.json');

// Put 1-3 filenames here (including a ~3h tape) to download locally for generating .peaks.json
const DOWNLOAD_ONLY = [
  '11-03301.mp3',
];

function toSeconds(len) {
  if (!len) return 0;
  return String(len)
    .split(':')
    .reverse()
    .reduce((acc, part, idx) => acc + Number(part) * 60 ** idx, 0);
}

function formatDuration(sec) {
  const h = String(Math.floor(sec / 3600)).padStart(2, '0');
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
  const s = String(Math.floor(sec % 60)).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

const res = await fetch(METADATA_URL);
const metadata = await res.json();
const allMp3s = metadata.files.filter((f) => f.name.endsWith('.mp3'));

if (process.argv.includes('--list')) {
  const sorted = allMp3s
    .map((f) => ({
      name: f.name,
      sec: toSeconds(f.length),
      mb: (Number(f.size || 0) / (1024 * 1024)).toFixed(1),
    }))
    .sort((a, b) => b.sec - a.sec);

  console.log(`Found ${sorted.length} MP3 recordings. Top 15 longest:\n`);
  for (const f of sorted.slice(0, 15)) {
    console.log(`${f.name.padEnd(24)} ${formatDuration(f.sec)}   ${f.mb.padStart(6)} MB`);
  }
  process.exit(0);
}

// 1. Build catalog with ALL MP3 recordings
const catalog = allMp3s.map((fileMeta) => {
  const id = path.parse(fileMeta.name).name;
  const durationSec = Math.round(toSeconds(fileMeta.length));
  return {
    id,
    title: fileMeta.title || `Apollo 11 Tape ${id}`,
    filename: fileMeta.name,
    durationSec,
    durationLabel: formatDuration(durationSec),
    audioUrl: `${DOWNLOAD_BASE}/${fileMeta.name}`,
    peaksUrl: `/peaks/${id}.peaks.json`,
  };
});

fs.mkdirSync(path.dirname(CATALOG_PATH), { recursive: true });
fs.writeFileSync(CATALOG_PATH, JSON.stringify(catalog, null, 2));
console.log(`Wrote ALL ${catalog.length} recordings to client/public/recordings.json`);

// 2. Download selected MP3s (or all if --all is passed)
const downloadAll = process.argv.includes('--all');
const targets = downloadAll ? allMp3s.map((f) => f.name) : DOWNLOAD_ONLY;

if (targets.length > 0) {
  fs.mkdirSync(AUDIO_DIR, { recursive: true });
  for (const filename of targets) {
    const dest = path.join(AUDIO_DIR, filename);
    if (fs.existsSync(dest)) {
      console.log(`Skipping ${filename} (already downloaded)`);
      continue;
    }

    console.log(`Downloading ${filename}...`);
    const audioRes = await fetch(`${DOWNLOAD_BASE}/${filename}`);
    if (!audioRes.ok) throw new Error(`Failed to fetch ${filename}: ${audioRes.status}`);
    await finished(Readable.fromWeb(audioRes.body).pipe(fs.createWriteStream(dest)));
    console.log(`Saved ${filename}`);
  }
}
