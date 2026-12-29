import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshotTime} from '../live-snapshot.mjs';

test('empty, partial and invalid feeds do not generate a date query', () => {
  for (const rows of [undefined, [], {}, [null], [0], [{}], [{snapshot_id: 1}]])
    assert.equal(snapshotTime(rows), null);
  for (const snapshot_id of ['2026/07/04/14', '2026/07/04//55', '2026/07/04/14/62',
      '2026/02/29/11/15','2026/02/28/24/10','2026/04/12/3/5x'])
    assert.equal(snapshotTime([{snapshot_id}]), null);
});

test('first valid loaded snapshot in UTC wins, with a valid pending row as fallback', () => {
  const row = {snapshot_id:'2026/12/29/01/01', etl_status:'pending'};
  const loaded = {snapshot_id:'2026/12/29/01/00/29', etl_status:'loaded'};
  assert.equal(snapshotTime([{},row]), Date.UTC(2026,11,29,1,1));
  assert.equal(snapshotTime([row,null,{etl_status:'loaded'},loaded,
    {snapshot_id:'2026/12/29/00/59',etl_status:'loaded'}]),Date.UTC(2026,11,29,1));
});
