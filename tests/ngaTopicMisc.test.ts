import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeNgaTopicMisc } from '../src/utils/ngaTopicMisc';

function record(type: number, value: number) {
  const buffer = Buffer.alloc(5);
  buffer[0] = type;
  if (type === 3) buffer.writeInt32BE(value, 1);
  else buffer.writeUInt32BE(value, 1);
  return buffer;
}

test('packed title flags, collection IDs and signed forum IDs decode independently', () => {
  const raw = Buffer.concat([record(1, 32), record(2, 47649084), record(3, -7)]).toString('base64');
  assert.deepEqual(decodeNgaTopicMisc(raw), { 1: 32, 2: 47649084, 3: -7 });
  assert.equal(decodeNgaTopicMisc(record(2, 0xffffffff).toString('base64'))[2], 0xffffffff);
});

test('unknown records are skipped and zero terminators stop decoding', () => {
  const raw = Buffer.concat([record(99, 123), record(2, 456), Buffer.from([0]), record(2, 789)]).toString('base64');
  assert.deepEqual(decodeNgaTopicMisc(raw), { 2: 456 });
});

test('absent, sentinel, invalid or truncated metadata cannot assign collection membership', () => {
  const truncated = Buffer.concat([record(2, 123), Buffer.from([1, 0, 0])]).toString('base64');
  for (const raw of [undefined, null, 1, {}, '', '~', '~1', '@invalid', 'AQ==', truncated]) {
    assert.deepEqual(decodeNgaTopicMisc(raw), {});
  }
});
