import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AMEBAD_ACK,
  AMEBAD_CMD_ERASE,
  AMEBAD_ENQ,
  AMEBAD_NAK,
  AMEBAD_SOH_1K,
  AmebaDSerialAdapter,
  buildAmebaDBlock,
  buildAmebaDEraseCommand,
  buildBaudNegotiationFrame,
  detectAmebaDNakStream,
  normalizeMacAddress,
  parseAmebaNormalBootOutput,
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

  let expectedSum = 0xff;
  for (let i = 0; i < 1031; i++) {
    expectedSum = (expectedSum + pkt[i]) & 0xff;
  }
  assert.equal(pkt[1031], expectedSum);
});

test('AmebaDSerialAdapter probes download mode and streams blocks with ACK', async () => {
  const responses = [
    new Uint8Array([AMEBAD_NAK, AMEBAD_NAK, AMEBAD_NAK]),
    new Uint8Array([AMEBAD_ACK]), // CMD_XMD 0x07 ACK
    new Uint8Array([AMEBAD_ACK]), // Block 1 ACK
    new Uint8Array([AMEBAD_ACK]), // Block 2 ACK
    new Uint8Array([AMEBAD_ACK]), // EOT 0x04 ACK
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

  assert.equal(writtenPackets.length, 4); // 0x07 + 2 blocks + 0x04 EOT
  assert.equal(lastProgress, 1500);
});

test('parseAmebaNormalBootOutput extracts Wi-Fi and BLE MACs from boot banner and ATW?', () => {
  const banner = 'arch:RTL8720DX,NULL company:Ai-Thinker|B&T ble_mac:94c960b71fcb wifi_mac:00e04c870000 ready';
  const parsed = parseAmebaNormalBootOutput(banner);
  assert.equal(parsed.wifiMac, '00:E0:4C:87:00:00');
  assert.equal(parsed.bleMac, '94:C9:60:B7:1F:CB');
  assert.equal(parsed.arch, 'RTL8720DX');

  const atwResp = '# ATW? STA,,1,OPEN,,11:22:33:44:55:68,192.168.1.80,192.168.1.1\r\n[ATW?] OK';
  const parsedAtw = parseAmebaNormalBootOutput(atwResp);
  assert.equal(parsedAtw.wifiMac, '11:22:33:44:55:68');
  assert.equal(normalizeMacAddress('aabbccddeeff'), 'AA:BB:CC:DD:EE:FF');
});

test('buildAmebaDEraseCommand encodes 24-bit flash offset and 4KB sector count', () => {
  // 0x08000000 -> flash offset 0x000000, 2 MB (0x200000) -> 512 sectors (0x0200)
  const full = buildAmebaDEraseCommand(0x08000000, 0x200000);
  assert.deepEqual(Array.from(full), [AMEBAD_CMD_ERASE, 0x00, 0x00, 0x00, 0x00, 0x02]);

  // 0x08106000 (OTA2) -> flash offset 0x106000, 4 KB -> 1 sector
  const ota2 = buildAmebaDEraseCommand(0x08106000, 4096);
  assert.deepEqual(Array.from(ota2), [AMEBAD_CMD_ERASE, 0x00, 0x60, 0x10, 0x01, 0x00]);

  // 16 MB (0x1000000) -> 4096 sectors (0x1000)
  const full16 = buildAmebaDEraseCommand(0x08000000, 0x1000000);
  assert.deepEqual(Array.from(full16), [AMEBAD_CMD_ERASE, 0x00, 0x00, 0x00, 0x00, 0x10]);
});
