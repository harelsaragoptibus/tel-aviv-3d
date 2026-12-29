// Open Bus snapshot identifiers contain UTC calendar fields, newest first.
// During a feed restart the response can be empty or have only partial rows.
export function snapshotTime(rows) {
  if (!Array.isArray(rows)) return null;
  let fallback = null;
  for (const row of rows) {
    if (typeof row?.snapshot_id !== 'string') continue;
    const parts = row.snapshot_id.split('/');
    if (parts.length < 5 || parts.slice(0,5).some(v => !/^\d+$/.test(v))) continue;
    const [year,month,day,hour,minute] = parts.map(Number);
    const stamp = Date.UTC(year, month - 1, day, hour, minute);
    const date = new Date(stamp);
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 ||
        date.getUTCDate() !== day || date.getUTCHours() !== hour ||
        date.getUTCMinutes() !== minute) continue;
    if (row.etl_status === 'loaded') return stamp;
    if (fallback == null) fallback = stamp;
  }
  return fallback;
}
