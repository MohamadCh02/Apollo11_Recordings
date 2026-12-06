import { useState } from 'react';
import { formatTime, parseGetToSec } from '../utils/time';

export default function TranscriptPanel({
  allTranscript,
  tapeStartGet,
  onTapeStartGetChange,
  currentTime,
  maxDuration,
  onJumpTo,
  onSyncLine,
  onPrefillMark,
}) {
  const [transcriptQuery, setTranscriptQuery] = useState('');
  const [showAllMissionLines, setShowAllMissionLines] = useState(false);

  const baseGetSec = parseGetToSec(tapeStartGet);

  const mappedLines = allTranscript.map((entry, idx) => ({
    ...entry,
    idx,
    tapeSec: entry.getSec - baseGetSec,
  }));

  const scopedLines = showAllMissionLines
    ? mappedLines
    : mappedLines.filter(
        (line) =>
          line.tapeSec >= 0 && (!maxDuration || line.tapeSec <= maxDuration),
      );

  const query = transcriptQuery.trim().toLowerCase();
  const visibleTranscript = query
    ? scopedLines.filter((line) =>
        `${line.get || ''} ${line.speaker || ''} ${line.text || ''}`
          .toLowerCase()
          .includes(query),
      )
    : scopedLines.slice(0, 200);

  const activeLineIdx = mappedLines.reduce(
    (acc, line) =>
      line.tapeSec >= 0 && line.tapeSec <= currentTime ? line.idx : acc,
    -1,
  );

  return (
    <section className="panel-card">
      <div className="transcript-header">
        <h2 className="section-heading">
          Apollo 11 Transcript{' '}
          <span className="count-pill">
            {allTranscript.length
              ? `${scopedLines.length} in window`
              : 'not loaded'}
          </span>
        </h2>
        <label className="get-control">
          Tape Start GET:
          <input
            type="text"
            className="input input-mono"
            value={tapeStartGet}
            onChange={(e) => onTapeStartGetChange(e.target.value)}
            title="Ground Elapsed Time at 00:00:00 of this tape (DD:HH:MM:SS)"
          />
        </label>
      </div>

      <div className="transcript-controls">
        <input
          type="text"
          className="input"
          placeholder="Search transcript by word, speaker (CDR, CC, LMP), or GET..."
          value={transcriptQuery}
          onChange={(e) => setTranscriptQuery(e.target.value)}
        />
        <button
          type="button"
          className="btn"
          onClick={() => setShowAllMissionLines((v) => !v)}
        >
          {showAllMissionLines
            ? 'Show Tape Window Only'
            : 'Search Entire Mission'}
        </button>
      </div>

      {!allTranscript.length ? (
        <div className="empty-state">
          Run <code>node scripts/fetch-transcript.mjs</code> to generate{' '}
          <code>client/public/transcripts/mission-transcript.json</code>.
        </div>
      ) : (
        <div className="transcript-list">
          {visibleTranscript.map((line) => {
            const isActive = line.idx === activeLineIdx;
            const inTape =
              line.tapeSec >= 0 &&
              (!maxDuration || line.tapeSec <= maxDuration);
            return (
              <div
                key={line.idx}
                className={`transcript-row ${isActive ? 'active' : ''}`}
              >
                <div
                  onClick={() => inTape && onJumpTo(line.tapeSec)}
                  className={`transcript-body ${inTape ? 'clickable' : ''}`}
                  title={
                    inTape
                      ? 'Click to jump to this moment on the tape'
                      : 'Outside current tape GET window (use Sync)'
                  }
                >
                  <div className="transcript-meta">
                    <span>GET {line.get}</span>
                    <span>·</span>
                    <span>
                      {inTape
                        ? `Tape ${formatTime(line.tapeSec)}`
                        : 'Outside window'}
                    </span>
                    {line.speaker && (
                      <span className="speaker-pill">{line.speaker}</span>
                    )}
                  </div>
                  <div className="transcript-text">{line.text}</div>
                </div>
                <div className="row-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onSyncLine(line)}
                    title="Align tape start GET to current playhead"
                  >
                    Sync
                  </button>
                  {inTape && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onPrefillMark(line)}
                    >
                      Mark
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
