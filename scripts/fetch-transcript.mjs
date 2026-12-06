import fs from 'node:fs/promises';
import path from 'node:path';

const LOCAL_CACHE = path.resolve('scripts/AS11_TEC.txt');
const OUT_FILE = path.resolve(
  'client/public/transcripts/mission-transcript.json',
);

function cleanTwoDigitToken(tok) {
  let s = tok.trim();
  // Common DjVu OCR substitutions in 2-digit GET columns
  s = s.replace(/1\+/g, '4').replace(/\+/g, '4');
  s = s.replace(/[oO]/g, '0').replace(/[iIl|]/g, '1');
  s = s.replace(/[^0-9]/g, '');
  if (!s) return null;
  if (s.length === 1) s = `0${s}`;
  if (s.length > 2) s = s.slice(-2);
  const num = Number(s);
  return Number.isFinite(num) && num >= 0 && num <= 99 ? s : null;
}

function normalizeSpeaker(tok) {
  const up = tok
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9/-]/g, '');
  if (/^CD[R1I*]$/.test(up) || up === 'CDII') return 'CDR';
  if (/^CM[P1I]$/.test(up)) return 'CMP';
  if (/^LM[P1I]$/.test(up)) return 'LMP';
  if (
    up === 'CC' ||
    up === 'SC' ||
    up === 'MS' ||
    up === 'LCC' ||
    up === 'CT' ||
    up === 'AB' ||
    up === 'HORNET' ||
    up === 'F' ||
    up === 'R'
  ) {
    return up;
  }
  return null;
}

function getToSeconds(dd, hh, mm, ss) {
  return Number(dd) * 86400 + Number(hh) * 3600 + Number(mm) * 60 + Number(ss);
}

async function main() {
  const raw = await fs.readFile(LOCAL_CACHE, 'utf8');
  if (/^\s*<!doctype html|<html[\s>]/i.test(raw)) {
    throw new Error('scripts/AS11_TEC.txt contains HTML, not transcript text.');
  }

  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const entries = [];
  let current = null;
  let i = 0;

  while (i < lines.length) {
    // Skip recurring page headers/footers
    if (
      /^(APOLLO 11|AIR-TO-GROUND|\(GOSS NET|Page\s+\d+|TAPE\s+\d+|MI\s*LA)/i.test(
        lines[i],
      )
    ) {
      i += 1;
      continue;
    }

    // Check if lines[i..i+4] form: DD, HH, MM, SS, SPEAKER
    if (i + 5 < lines.length) {
      const dd = cleanTwoDigitToken(lines[i]);
      const hh = cleanTwoDigitToken(lines[i + 1]);
      const mm = cleanTwoDigitToken(lines[i + 2]);
      const ss = cleanTwoDigitToken(lines[i + 3]);
      const speaker = normalizeSpeaker(lines[i + 4]);

      if (
        dd !== null &&
        hh !== null &&
        mm !== null &&
        ss !== null &&
        Number(hh) < 24 &&
        Number(mm) < 60 &&
        Number(ss) < 60 &&
        speaker
      ) {
        if (current && current.text.trim()) {
          entries.push(current);
        }
        current = {
          get: `${dd}:${hh}:${mm}:${ss}`,
          getSec: getToSeconds(dd, hh, mm, ss),
          speaker,
          text: '',
        };
        i += 5;
        continue;
      }
    }

    // Also support single-line format just in case later pages merge columns
    const singleMatch = lines[i].match(
      /^(\S{1,4})\s+(\S{1,4})\s+(\S{1,4})\s+(\S{1,4})\s+([A-Za-z0-9*]{1,8})\s+(.*)$/,
    );
    if (singleMatch) {
      const dd = cleanTwoDigitToken(singleMatch[1]);
      const hh = cleanTwoDigitToken(singleMatch[2]);
      const mm = cleanTwoDigitToken(singleMatch[3]);
      const ss = cleanTwoDigitToken(singleMatch[4]);
      const speaker = normalizeSpeaker(singleMatch[5]);
      if (
        dd &&
        hh &&
        mm &&
        ss &&
        speaker &&
        Number(hh) < 24 &&
        Number(mm) < 60 &&
        Number(ss) < 60
      ) {
        if (current && current.text.trim()) {
          entries.push(current);
        }
        current = {
          get: `${dd}:${hh}:${mm}:${ss}`,
          getSec: getToSeconds(dd, hh, mm, ss),
          speaker,
          text: singleMatch[6].trim(),
        };
        i += 1;
        continue;
      }
    }

    if (current) {
      current.text = current.text ? `${current.text} ${lines[i]}` : lines[i];
    }
    i += 1;
  }

  if (current && current.text.trim()) {
    entries.push(current);
  }

  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true });
  await fs.writeFile(OUT_FILE, JSON.stringify(entries, null, 2), 'utf8');
  console.log(`Saved ${entries.length} real transcript entries to ${OUT_FILE}`);
  if (entries.length > 0) {
    console.log('Sample first 3 entries:', entries.slice(0, 3));
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
