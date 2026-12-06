import { formatTime } from '../utils/time';

export default function MarksSidebar({
  marks,
  copiedId,
  onJumpTo,
  onShareMark,
  onDeleteMark,
}) {
  return (
    <aside className="sidebar sidebar-right">
      <h2 className="sidebar-title">
        Marks
        <span className="count-pill">{marks.length}</span>
      </h2>
      {marks.length === 0 ? (
        <div className="empty-state">
          No marks yet on this recording. Click the waveform or drag a passage
          to annotate a moment.
        </div>
      ) : (
        <div className="marks-list">
          {marks.map((m) => (
            <div key={m.id} className="mark-card">
              <div className="mark-card-title">{m.title}</div>
              <div className="mark-card-time">
                {formatTime(m.start_sec)}
                {typeof m.end_sec === 'number'
                  ? ` – ${formatTime(m.end_sec)}`
                  : ''}
              </div>
              {m.comment && (
                <div className="mark-card-comment">{m.comment}</div>
              )}
              <div className="row-actions">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onJumpTo(m.start_sec)}
                >
                  Jump
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    onShareMark(m.start_sec, m.end_sec, `mark-${m.id}`)
                  }
                >
                  {copiedId === `mark-${m.id}` ? 'Copied!' : 'Share'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => onDeleteMark(m.id)}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
