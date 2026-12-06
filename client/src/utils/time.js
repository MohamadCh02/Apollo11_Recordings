export function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00:00';
  const total = Math.floor(sec);
  const h = String(Math.floor(total / 3600)).padStart(2, '0');
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function parseGetToSec(getStr) {
  const parts = String(getStr || '')
    .trim()
    .split(':')
    .map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n) || n < 0)) {
    return 0;
  }
  const [d, h, m, s] = parts;
  return d * 86400 + h * 3600 + m * 60 + s;
}

export function formatSecToGet(totalSec) {
  const safe = Math.max(
    0,
    Math.floor(Number.isFinite(totalSec) ? totalSec : 0),
  );
  const d = String(Math.floor(safe / 86400)).padStart(2, '0');
  const h = String(Math.floor((safe % 86400) / 3600)).padStart(2, '0');
  const m = String(Math.floor((safe % 3600) / 60)).padStart(2, '0');
  const s = String(safe % 60).padStart(2, '0');
  return `${d}:${h}:${m}:${s}`;
}
