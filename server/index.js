import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';
import cors from 'cors';

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

const dataDir = fileURLToPath(new URL('../data', import.meta.url));
fs.mkdirSync(dataDir, { recursive: true });
const db = new DatabaseSync(`${dataDir}/marks.db`);

db.exec(`
  CREATE TABLE IF NOT EXISTS marks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recording_id TEXT NOT NULL,
    start_sec REAL NOT NULL,
    end_sec REAL,
    title TEXT NOT NULL,
    comment TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_marks_recording ON marks(recording_id, start_sec);
`);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/marks', (req, res) => {
  const { recordingId } = req.query;
  const rows = recordingId
    ? db
        .prepare(
          'SELECT * FROM marks WHERE recording_id = ? ORDER BY start_sec ASC',
        )
        .all(recordingId)
    : db
        .prepare('SELECT * FROM marks ORDER BY recording_id ASC, start_sec ASC')
        .all();
  res.json(rows);
});

app.post('/api/marks', (req, res) => {
  const {
    recording_id,
    start_sec,
    end_sec = null,
    title,
    comment = '',
  } = req.body;
  if (
    !recording_id ||
    typeof start_sec !== 'number' ||
    Number.isNaN(start_sec) ||
    !title?.trim()
  ) {
    return res
      .status(400)
      .json({ error: 'recording_id, start_sec, and title are required' });
  }

  const info = db
    .prepare(
      'INSERT INTO marks (recording_id, start_sec, end_sec, title, comment) VALUES (?, ?, ?, ?, ?)',
    )
    .run(recording_id, start_sec, end_sec, title.trim(), comment.trim());

  const created = db
    .prepare('SELECT * FROM marks WHERE id = ?')
    .get(info.lastInsertRowid);
  res.status(201).json(created);
});

app.delete('/api/marks/:id', (req, res) => {
  db.prepare('DELETE FROM marks WHERE id = ?').run(Number(req.params.id));
  res.status(204).end();
});

app.listen(PORT, () => {
  console.log(`API listening on http://localhost:${PORT}`);
});
