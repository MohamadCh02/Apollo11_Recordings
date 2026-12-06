import { useEffect, useRef, useState } from 'react';
import WaveSurfer from 'wavesurfer.js';
import Minimap from 'wavesurfer.js/dist/plugins/minimap.esm.js';
import Regions from 'wavesurfer.js/dist/plugins/regions.esm.js';
import MarkForm from './components/MarkForm';
import MarksSidebar from './components/MarksSidebar';
import RecordingSidebar from './components/RecordingSidebar';
import TranscriptPanel from './components/TranscriptPanel';
import { formatSecToGet, formatTime } from './utils/time';
import './App.css';

const GET_OFFSETS_STORAGE_KEY = 'apollo11_tape_get_offsets';

function loadSavedOffsets() {
  try {
    const raw = localStorage.getItem(GET_OFFSETS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export default function App() {
  const [recordings, setRecordings] = useState([]);
  const [selected, setSelected] = useState(null);
  const [marks, setMarks] = useState([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [zoom, setZoom] = useState(10);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [draftRange, setDraftRange] = useState(null);
  const [sharedRange, setSharedRange] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');

  const [allTranscript, setAllTranscript] = useState([]);
  const [getOffsets, setGetOffsets] = useState(() => loadSavedOffsets());
  const [tapeStartGet, setTapeStartGet] = useState('00:00:00:00');

  const waveformRef = useRef(null);
  const minimapRef = useRef(null);
  const wsRef = useRef(null);
  const regionsRef = useRef(null);
  const pendingSeekRef = useRef(null);

  useEffect(() => {
    fetch('/recordings.json')
      .then((r) => r.json())
      .then((list) => {
        setRecordings(list);

        const params = new URLSearchParams(window.location.search);
        const paramRec = params.get('recording');
        const paramStart = Number(params.get('t'));
        const paramEnd = Number(params.get('end'));

        const matched =
          (paramRec &&
            list.find(
              (item) => item.id === paramRec || item.filename === paramRec,
            )) ||
          list.find((item) => item.filename === '11-03301.mp3') ||
          list[0];

        if (
          matched &&
          Number.isFinite(paramStart) &&
          paramStart >= 0 &&
          params.has('t')
        ) {
          pendingSeekRef.current = {
            recordingId: matched.id,
            start: paramStart,
            end:
              Number.isFinite(paramEnd) && paramEnd > paramStart
                ? paramEnd
                : null,
          };
        }

        if (matched) setSelected(matched);
      })
      .catch((err) =>
        setStatusMsg(`Failed to load recordings: ${err.message}`),
      );
  }, []);

  useEffect(() => {
    fetch('/transcripts/mission-transcript.json')
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (!Array.isArray(rows)) return setAllTranscript([]);
        const sorted = [...rows].sort(
          (a, b) => (a.getSec ?? 0) - (b.getSec ?? 0),
        );
        setAllTranscript(sorted);
      })
      .catch(() => setAllTranscript([]));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(GET_OFFSETS_STORAGE_KEY, JSON.stringify(getOffsets));
    } catch {
      // Ignore storage quota errors
    }
  }, [getOffsets]);

  useEffect(() => {
    if (!selected) return;
    setTapeStartGet(getOffsets[selected.id] || '00:00:00:00');
  }, [selected]);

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
      if (region.id?.startsWith('mark-') || region.id === 'shared-moment')
        return;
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
      let isLocalAudio = false;
      try {
        const head = await fetch(localAudioUrl, {
          method: 'HEAD',
          cache: 'no-store',
        });
        const contentType = head.headers.get('content-type') || '';
        if (head.ok && contentType.startsWith('audio/')) {
          audioSrc = localAudioUrl;
          isLocalAudio = true;
        }
      } catch {
        audioSrc = selected.audioUrl;
      }

      if (cancelled) return;
      setDuration(selected.durationSec || 0);
      const sourceLabel = isLocalAudio ? 'Local audio' : 'Archive.org stream';
      setStatusMsg(
        peaksData
          ? `Precomputed peaks · ${sourceLabel}`
          : `${sourceLabel} (no peaks file)`,
      );

      if (peaksData?.length) {
        await ws.load(audioSrc, [peaksData], selected.durationSec || undefined);
      } else {
        await ws.load(audioSrc);
      }

      if (cancelled) return;

      const pending = pendingSeekRef.current;
      if (pending && pending.recordingId === selected.id) {
        const totalDur = ws.getDuration() || selected.durationSec || 0;
        if (totalDur > 0) {
          const clamped = Math.min(Math.max(pending.start, 0), totalDur);
          ws.seekTo(clamped / totalDur);
          setCurrentTime(clamped);
        }
        if (pending.end && pending.end > pending.start) {
          setSharedRange({
            recordingId: selected.id,
            start: pending.start,
            end: pending.end,
          });
        }
        pendingSeekRef.current = null;
      }
    })();

    return () => {
      cancelled = true;
      ws.destroy();
      wsRef.current = null;
    };
  }, [selected]);

  useEffect(() => {
    if (wsRef.current) wsRef.current.zoom(zoom);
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
    if (
      sharedRange &&
      sharedRange.recordingId === selected?.id &&
      sharedRange.end > sharedRange.start
    ) {
      regions.addRegion({
        id: 'shared-moment',
        start: sharedRange.start,
        end: sharedRange.end,
        color: 'rgba(34, 197, 94, 0.28)',
        drag: false,
        resize: false,
      });
    }
  }, [marks, sharedRange, selected]);

  function updateTapeStartGet(nextValue) {
    setTapeStartGet(nextValue);
    if (!selected) return;
    setGetOffsets((prev) => ({ ...prev, [selected.id]: nextValue }));
  }

  function handleSelectRecording(rec) {
    setSharedRange(null);
    setDraftRange(null);
    setSelected(rec);
  }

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
    const totalDur = duration || selected?.durationSec || 0;
    if (!ws || !totalDur || !Number.isFinite(sec)) return;
    const clamped = Math.min(Math.max(sec, 0), totalDur);
    ws.seekTo(clamped / totalDur);
  }

  async function copyShareLink(startSec, endSec = null, key = 'playhead') {
    if (!selected) return;
    const url = new URL(window.location.href);
    url.searchParams.set('recording', selected.id);
    url.searchParams.set('t', String(Math.max(0, Math.floor(startSec))));
    if (typeof endSec === 'number' && endSec > startSec) {
      url.searchParams.set('end', String(Math.floor(endSec)));
    } else {
      url.searchParams.delete('end');
    }

    window.history.replaceState({}, '', url);
    try {
      await navigator.clipboard.writeText(url.toString());
    } catch {
      window.prompt('Copy share link:', url.toString());
    }

    setCopiedId(key);
    setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 2000);
  }

  function syncLineToPlayhead(entry) {
    const newStartSec = Math.max(0, Math.round(entry.getSec - currentTime));
    updateTapeStartGet(formatSecToGet(newStartSec));
  }

  function prefillFromTranscript(entry) {
    jumpTo(Math.max(0, entry.tapeSec));
    if (draftRange?.region) draftRange.region.remove();
    setDraftRange(null);
    setTitle(
      `${entry.speaker ? `${entry.speaker}: ` : ''}${entry.text.slice(0, 48)}`,
    );
    setComment(`[GET ${entry.get}] ${entry.text}`);
  }

  const maxDur = duration || selected?.durationSec || 0;

  return (
    <div className="app-shell">
      <RecordingSidebar
        recordings={recordings}
        selectedId={selected?.id}
        onSelect={handleSelectRecording}
      />

      <main className="main-stage">
        {selected ? (
          <>
            <header className="stage-header">
              <div>
                <h1 className="stage-title">{selected.title}</h1>
                <div className="stage-subtitle">{selected.filename}</div>
              </div>
              {statusMsg && <span className="status-badge">{statusMsg}</span>}
            </header>

            <section className="panel-card">
              <div className="transport-bar">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => wsRef.current?.playPause()}
                >
                  {isPlaying ? 'Pause' : 'Play'}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    copyShareLink(
                      draftRange ? draftRange.start : currentTime,
                      draftRange ? draftRange.end : null,
                      'playhead',
                    )
                  }
                >
                  {copiedId === 'playhead' ? 'Link Copied!' : 'Share Moment'}
                </button>
                <span className="time-readout">
                  {formatTime(currentTime)} / {formatTime(maxDur)}
                </span>
                <label className="zoom-control">
                  Zoom ({zoom} px/s)
                  <input
                    type="range"
                    min="1"
                    max="60"
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                  />
                </label>
              </div>

              <div ref={minimapRef} className="minimap-box" />
              <div ref={waveformRef} className="waveform-box" />
            </section>

            <MarkForm
              currentTime={currentTime}
              draftRange={draftRange}
              title={title}
              comment={comment}
              onTitleChange={setTitle}
              onCommentChange={setComment}
              onSubmit={handleSaveMark}
              onClearSelection={() => {
                draftRange?.region?.remove();
                setDraftRange(null);
              }}
            />

            <TranscriptPanel
              allTranscript={allTranscript}
              tapeStartGet={tapeStartGet}
              onTapeStartGetChange={updateTapeStartGet}
              currentTime={currentTime}
              maxDuration={maxDur}
              onJumpTo={jumpTo}
              onSyncLine={syncLineToPlayhead}
              onPrefillMark={prefillFromTranscript}
            />
          </>
        ) : (
          <div className="empty-state">Loading Apollo 11 tape catalog...</div>
        )}
      </main>

      <MarksSidebar
        marks={marks}
        copiedId={copiedId}
        onJumpTo={jumpTo}
        onShareMark={copyShareLink}
        onDeleteMark={handleDeleteMark}
      />
    </div>
  );
}
