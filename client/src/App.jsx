import { useEffect, useRef, useState } from 'react';
import WaveSurfer from 'wavesurfer.js';
import Minimap from 'wavesurfer.js/dist/plugins/minimap.esm.js';
import Regions from 'wavesurfer.js/dist/plugins/regions.esm.js';

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00:00';
  const total = Math.floor(sec);
  const h = String(Math.floor(total / 3600)).padStart(2, '0');
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export default function App() {
  const [recordings, setRecordings] = useState([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [marks, setMarks] = useState([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [zoom, setZoom] = useState(10);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [draftRange, setDraftRange] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');

  const waveformRef = useRef(null);
  const minimapRef = useRef(null);
  const wsRef = useRef(null);
  const regionsRef = useRef(null);

  useEffect(() => {
    fetch('/recordings.json')
      .then((r) => r.json())
      .then((list) => {
        setRecordings(list);
        const preferred =
          list.find((item) => item.filename === '168-AAA.mp3') || list[0];
        if (preferred) setSelected(preferred);
      })
      .catch((err) =>
        setStatusMsg(`Failed to load recordings: ${err.message}`),
      );
  }, []);

  useEffect(() => {
    if (!selected) return;
    fetch(`/api/marks?recordingId=${encodeURIComponent(selected.id)}`)
      .then((r) => r.json())
      .then(setMarks)
      .catch(() => setMarks([]));
  }, [selected]);

  useEffect(() => {
    if (!selected || !waveformRef.current || !minimapRef.current) return;

    let cancelled = false;
    const regions = Regions.create();
    regionsRef.current = regions;

    const ws = WaveSurfer.create({
      container: waveformRef.current,
      height: 110,
      waveColor: '#64748b',
      progressColor: '#38bdf8',
      cursorColor: '#f97316',
      barWidth: 2,
      barGap: 1,
      minPxPerSec: zoom,
      plugins: [
        regions,
        Minimap.create({
          container: minimapRef.current,
          height: 36,
          waveColor: '#94a3b8',
          progressColor: '#0284c7',
        }),
      ],
    });

    wsRef.current = ws;

    ws.on('timeupdate', (t) => setCurrentTime(t));
    ws.on('decode', (d) => setDuration(d));
    ws.on('play', () => setIsPlaying(true));
    ws.on('pause', () => setIsPlaying(false));
    ws.on('finish', () => setIsPlaying(false));

    regions.enableDragSelection({ color: 'rgba(249, 115, 22, 0.22)' });
    regions.on('region-created', (region) => {
      if (region.id?.startsWith('mark-')) return;
      setDraftRange({ start: region.start, end: region.end, region });
    });

    (async () => {
      let peaksData = null;
      try {
        const pRes = await fetch(selected.peaksUrl);
        if (pRes.ok) {
          const raw = await pRes.json();
          peaksData = Array.isArray(raw) ? raw : raw.data;
        }
      } catch {
        peaksData = null;
      }

      if (cancelled) return;

      const localAudioUrl = `/audio/${selected.filename}`;
      let audioSrc = selected.audioUrl;
      try {
        const head = await fetch(localAudioUrl, { method: 'HEAD' });
        if (head.ok) audioSrc = localAudioUrl;
      } catch {
        audioSrc = selected.audioUrl;
      }

      if (cancelled) return;
      setDuration(selected.durationSec || 0);
      setStatusMsg(
        peaksData
          ? 'Loaded precomputed waveform peaks'
          : 'Streaming audio (no peaks file yet)',
      );

      if (peaksData?.length) {
        await ws.load(audioSrc, [peaksData], selected.durationSec || undefined);
      } else {
        await ws.load(audioSrc);
      }
    })();

    return () => {
      cancelled = true;
      ws.destroy();
      wsRef.current = null;
    };
  }, [selected]);

  useEffect(() => {
    if (wsRef.current) {
      wsRef.current.zoom(zoom);
    }
  }, [zoom]);

  useEffect(() => {
    const regions = regionsRef.current;
    if (!regions) return;
    regions.clearRegions();
    for (const m of marks) {
      if (typeof m.end_sec === 'number' && m.end_sec > m.start_sec) {
        regions.addRegion({
          id: `mark-${m.id}`,
          start: m.start_sec,
          end: m.end_sec,
          color: 'rgba(56, 189, 248, 0.24)',
          drag: false,
          resize: false,
        });
      }
    }
  }, [marks]);

  async function handleSaveMark(e) {
    e.preventDefault();
    if (!selected || !title.trim()) return;

    const startSec = draftRange ? draftRange.start : currentTime;
    const endSec =
      draftRange && draftRange.end > draftRange.start ? draftRange.end : null;

    const res = await fetch('/api/marks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recording_id: selected.id,
        start_sec: Number(startSec.toFixed(2)),
        end_sec: endSec !== null ? Number(endSec.toFixed(2)) : null,
        title: title.trim(),
        comment: comment.trim(),
      }),
    });

    if (res.ok) {
      const created = await res.json();
      setMarks((prev) =>
        [...prev, created].sort((a, b) => a.start_sec - b.start_sec),
      );
      setTitle('');
      setComment('');
      if (draftRange?.region) draftRange.region.remove();
      setDraftRange(null);
    }
  }

  async function handleDeleteMark(id) {
    await fetch(`/api/marks/${id}`, { method: 'DELETE' });
    setMarks((prev) => prev.filter((m) => m.id !== id));
  }

  function jumpTo(sec) {
    const ws = wsRef.current;
    if (!ws || !duration) return;
    ws.seekTo(Math.min(Math.max(sec / duration, 0), 1));
  }

  const filtered = recordings.filter((r) =>
    `${r.id} ${r.title} ${r.filename}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '280px 1fr 300px',
        height: '100vh',
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <aside
        style={{
          borderRight: '1px solid #cbd5e1',
          padding: 12,
          overflowY: 'auto',
        }}
      >
        <h2 style={{ marginTop: 0, fontSize: 16 }}>
          Apollo 11 Tapes ({recordings.length})
        </h2>
        <input
          type="text"
          placeholder="Filter recordings..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{
            width: '100%',
            padding: 6,
            marginBottom: 10,
            boxSizing: 'border-box',
          }}
        />
        {filtered.map((rec) => (
          <button
            key={rec.id}
            onClick={() => setSelected(rec)}
            style={{
              display: 'block',
              width: '100%',
              textAlign: 'left',
              padding: '8px 10px',
              marginBottom: 4,
              border: '1px solid #e2e8f0',
              background: selected?.id === rec.id ? '#e0f2fe' : '#fff',
              cursor: 'pointer',
              color: '#0f172a',
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 13 }}>{rec.filename}</div>
            <div style={{ fontSize: 12, color: '#475569' }}>
              {rec.durationLabel}
            </div>
          </button>
        ))}
      </aside>

      <main style={{ padding: 18, overflowY: 'auto' }}>
        {selected ? (
          <>
            <h1 style={{ marginTop: 0, fontSize: 20 }}>
              {selected.title} ({selected.filename})
            </h1>
            <div style={{ fontSize: 12, color: '#475569', marginBottom: 10 }}>
              {statusMsg}
            </div>

            <div
              style={{
                display: 'flex',
                gap: 8,
                alignItems: 'center',
                marginBottom: 12,
                flexWrap: 'wrap',
              }}
            >
              <button onClick={() => wsRef.current?.playPause()}>
                {isPlaying ? 'Pause' : 'Play'}
              </button>
              <span style={{ fontFamily: 'monospace' }}>
                {formatTime(currentTime)} /{' '}
                {formatTime(duration || selected.durationSec)}
              </span>
              <label style={{ marginLeft: 'auto', fontSize: 13 }}>
                Zoom (px/s):{' '}
                <input
                  type="range"
                  min="1"
                  max="60"
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                />
              </label>
            </div>

            <div ref={minimapRef} style={{ marginBottom: 8 }} />
            <div
              ref={waveformRef}
              style={{
                border: '1px solid #cbd5e1',
                borderRadius: 4,
                padding: 4,
              }}
            />

            <form
              onSubmit={handleSaveMark}
              style={{ marginTop: 16, display: 'grid', gap: 8, maxWidth: 520 }}
            >
              <div style={{ fontWeight: 600 }}>
                New Mark at{' '}
                {formatTime(draftRange ? draftRange.start : currentTime)}
                {draftRange && draftRange.end > draftRange.start
                  ? ` → ${formatTime(draftRange.end)} (Passage)`
                  : ' (Point)'}
              </div>
              <input
                type="text"
                placeholder="Mark title (e.g. Liftoff / Key exchange)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                style={{ padding: 8 }}
              />
              <textarea
                placeholder="Optional note or comment..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={2}
                style={{ padding: 8 }}
              />
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="submit">Save Mark</button>
                {draftRange && (
                  <button
                    type="button"
                    onClick={() => {
                      draftRange.region?.remove();
                      setDraftRange(null);
                    }}
                  >
                    Clear Selection
                  </button>
                )}
              </div>
            </form>
          </>
        ) : (
          <p>Loading catalog...</p>
        )}
      </main>

      <aside
        style={{
          borderLeft: '1px solid #cbd5e1',
          padding: 12,
          overflowY: 'auto',
        }}
      >
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Marks ({marks.length})</h2>
        {marks.map((m) => (
          <div
            key={m.id}
            style={{
              border: '1px solid #e2e8f0',
              padding: 8,
              marginBottom: 8,
              borderRadius: 4,
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 14 }}>{m.title}</div>
            <div
              style={{
                fontSize: 12,
                color: '#0284c7',
                fontFamily: 'monospace',
                margin: '4px 0',
              }}
            >
              {formatTime(m.start_sec)}
              {typeof m.end_sec === 'number'
                ? ` – ${formatTime(m.end_sec)}`
                : ''}
            </div>
            {m.comment && (
              <div style={{ fontSize: 12, color: '#334155', marginBottom: 6 }}>
                {m.comment}
              </div>
            )}
            <div style={{ display: 'flex', gap: 6 }}>
              <button onClick={() => jumpTo(m.start_sec)}>Jump</button>
              <button onClick={() => handleDeleteMark(m.id)}>Delete</button>
            </div>
          </div>
        ))}
      </aside>
    </div>
  );
}
