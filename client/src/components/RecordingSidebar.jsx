import { useState } from 'react';

export default function RecordingSidebar({ recordings, selectedId, onSelect }) {
  const [search, setSearch] = useState('');

  const filtered = recordings.filter((r) =>
    `${r.id} ${r.title} ${r.filename}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  return (
    <aside className="sidebar sidebar-left">
      <h2 className="sidebar-title">
        Apollo 11 Tapes
        <span className="count-pill">{recordings.length}</span>
      </h2>
      <input
        type="text"
        className="input"
        placeholder="Filter recordings..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="tape-list">
        {filtered.map((rec) => (
          <button
            key={rec.id}
            type="button"
            title={rec.filename}
            onClick={() => onSelect(rec)}
            className={`tape-item ${selectedId === rec.id ? 'active' : ''}`}
          >
            <div className="tape-name">{rec.filename}</div>
            <div className="tape-duration">{rec.durationLabel}</div>
          </button>
        ))}
      </div>
    </aside>
  );
}
