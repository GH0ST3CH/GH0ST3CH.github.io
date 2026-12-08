import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AMEBAD_ACK,
  AMEBAD_ENQ,
  AMEBAD_NAK,
  AMEBAD_SOH_1K,
  AmebaDSerialAdapter,
  buildAmebaDBlock,
  buildBaudNegotiationFrame,
  detectAmebaDNakStream,
} from '../src/flasher/drivers/amebadProtocol.mjs';

test('detectAmebaDNakStream identifies 0x15 NAK heartbeat', () => {
  assert.equal(detectAmebaDNakStream(new Uint8Array([AMEBAD_NAK, AMEBAD_NAK, AMEBAD_NAK])), true);
  assert.equal(detectAmebaDNakStream(new Uint8Array([0x00, 0x01, 0x02])), false);
});

test('buildBaudNegotiationFrame creates valid ENQ + speed code frame', () => {
  const frame = buildBaudNegotiationFrame(1500000);
  assert.deepEqual(frame, new Uint8Array([AMEBAD_ENQ, 0x18]));
  assert.throws(() => buildBaudNegotiationFrame(12345), /Unsupported AmebaD baud rate/);
});

test('buildAmebaDBlock constructs 1032-byte framed block with padding and checksum', () => {
  const chunk = new Uint8Array([0x10, 0x20, 0x30]);
  const pkt = buildAmebaDBlock(1, 0x08000000, chunk);

  assert.equal(pkt.length, 1032);
  assert.equal(pkt[0], AMEBAD_SOH_1K);
  assert.equal(pkt[1], 1);
  assert.equal(pkt[2], 0xfe);
  // Little-endian 0x08000000 -> [0x00, 0x00, 0x00, 0x08]
  assert.deepEqual(pkt.subarray(3, 7), new Uint8Array([0x00, 0x00, 0x00, 0x08]));
  assert.deepEqual(pkt.subarray(7, 10), chunk);
  assert.equal(pkt[10], 0xff); // padded

  let expectedSum = 0;
  for (let i = 7; i < 1031; i++) {
    expectedSum = (expectedSum + pkt[i]) & 0xff;
  }
  assert.equal(pkt[1031], expectedSum);
});

test('AmebaDSerialAdapter probes download mode and streams blocks with ACK', async () => {
  const responses = [
    new Uint8Array([AMEBAD_NAK, AMEBAD_NAK, AMEBAD_NAK]),
    new Uint8Array([AMEBAD_ACK]),
    new Uint8Array([AMEBAD_ACK]),
  ];
  let respIdx = 0;
  const writtenPackets = [];

  const mockPort = {
    async open() {},
    async close() {},
    readable: {
      getReader() {
        return {
          async read() {
            const val = responses[respIdx++];
            if (!val) return { value: undefined, done: true };
            return { value: val, done: false };
          },
          async cancel() {},
          releaseLock() {},
        };
      },
    },
    writable: {
      getWriter() {
        return {
          async write(data) {
            writtenPackets.push(data);
          },
          releaseLock() {},
        };
      },
    },
  };

  const logs = [];
  const adapter = new AmebaDSerialAdapter(mockPort, {
    log: (level, message) => logs.push({ level, message }),
    rawWrite: () => {},
  });

  await adapter.open(115200);
  const detected = await adapter.probeDownloadMode();
  assert.equal(detected, true);

  let lastProgress = 0;
  await adapter.sendImageBlocks(new Uint8Array(1500), 0x08000000, (w) => {
    lastProgress = w;
  });

  assert.equal(writtenPackets.length, 2);
  assert.equal(lastProgress, 1500);
});
