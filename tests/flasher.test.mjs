import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBytes,
  parseHexOffset,
  validateFirmwareFiles,
} from '../src/flasher/firmwareValidator.mjs';

test('parseHexOffset parses valid hex offsets and rejects malformed ones', () => {
  assert.deepEqual(parseHexOffset('0x1000'), {
    valid: true,
    value: 0x1000,
    error: null,
  });
  assert.deepEqual(parseHexOffset('0x08000000'), {
    valid: true,
    value: 0x08000000,
    error: null,
  });
  assert.equal(parseHexOffset('1000').valid, false);
  assert.equal(parseHexOffset('0xGGGG').valid, false);
  assert.equal(parseHexOffset('').valid, false);
});

test('formatBytes formats B, KB, and MB cleanly', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(4096), '4.0 KB');
  assert.equal(formatBytes(4 * 1024 * 1024), '4.00 MB');
});

test('validateFirmwareFiles accepts valid non-overlapping multi-BIN Espressif package', () => {
  const files = [
    {
      id: '1',
      fileName: 'bootloader.bin',
      sizeBytes: 0x4000,
      offsetHex: '0x1000',
      offsetNum: 0x1000,
      data: new Uint8Array(0x4000),
    },
    {
      id: '2',
      fileName: 'partition-table.bin',
      sizeBytes: 0x1000,
      offsetHex: '0x8000',
      offsetNum: 0x8000,
      data: new Uint8Array(0x1000),
    },
    {
      id: '3',
      fileName: 'firmware.bin',
      sizeBytes: 0x20000,
      offsetHex: '0x10000',
      offsetNum: 0x10000,
      data: new Uint8Array(0x20000),
    },
  ];
  const res = validateFirmwareFiles(files, 4 * 1024 * 1024, 'espressif');
  assert.equal(res.valid, true);
  assert.equal(res.errors.length, 0);
});

test('validateFirmwareFiles detects overlapping ranges and flash boundary overflow', () => {
  const overlapping = [
    {
      id: '1',
      fileName: 'a.bin',
      sizeBytes: 0x8000,
      offsetHex: '0x1000',
      offsetNum: 0x1000,
      data: new Uint8Array(0x8000),
    },
    {
      id: '2',
      fileName: 'b.bin',
      sizeBytes: 0x1000,
      offsetHex: '0x8000',
      offsetNum: 0x8000,
      data: new Uint8Array(0x1000),
    },
  ];
  const res1 = validateFirmwareFiles(overlapping, 4 * 1024 * 1024, 'espressif');
  assert.equal(res1.valid, false);
  assert.match(res1.errors[0], /Overlapping flash range/);

  const overflow = [
    {
      id: '3',
      fileName: 'huge.bin',
      sizeBytes: 0x100000,
      offsetHex: '0x380000',
      offsetNum: 0x380000,
      data: new Uint8Array(0x100000),
    },
  ];
  const res2 = validateFirmwareFiles(overflow, 4 * 1024 * 1024, 'espressif');
  assert.equal(res2.valid, false);
  assert.match(res2.errors[0], /exceeds detected flash size/);
});

test('validateFirmwareFiles rejects empty and unsafe/unsupported file formats', () => {
  const res = validateFirmwareFiles([
    {
      id: '1',
      fileName: 'payload.html',
      sizeBytes: 100,
      offsetHex: '0x1000',
      offsetNum: 0x1000,
      data: new Uint8Array(100),
    },
    {
      id: '2',
      fileName: 'empty.bin',
      sizeBytes: 0,
      offsetHex: '0x10000',
      offsetNum: 0x10000,
      data: new Uint8Array(0),
    },
  ]);
  assert.equal(res.valid, false);
  assert.equal(res.errors.length, 2);
});
