import { formatTime } from '../utils/time';

export default function MarkForm({
  currentTime,
  draftRange,
  title,
  comment,
  onTitleChange,
  onCommentChange,
  onSubmit,
  onClearSelection,
}) {
  const isPassage = draftRange && draftRange.end > draftRange.start;

  return (
    <form onSubmit={onSubmit} className="panel-card mark-form">
      <div className="mark-form-header">
        <span>
          New Mark at {formatTime(draftRange ? draftRange.start : currentTime)}
          {isPassage ? ` → ${formatTime(draftRange.end)}` : ''}
        </span>
        <span className="mark-type-tag">{isPassage ? 'Passage' : 'Point'}</span>
      </div>
      <input
        type="text"
        className="input"
        placeholder="Mark title (e.g. Liftoff / Key exchange)"
        value={title}
        onChange={(e) => onTitleChange(e.target.value)}
        required
      />
      <textarea
        className="textarea"
        placeholder="Optional note or comment..."
        value={comment}
        onChange={(e) => onCommentChange(e.target.value)}
        rows={2}
      />
      <div className="form-actions">
        <button type="submit" className="btn btn-primary">
          Save Mark
        </button>
        {draftRange && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onClearSelection}
          >
            Clear Selection
          </button>
        )}
      </div>
    </form>
  );
}
