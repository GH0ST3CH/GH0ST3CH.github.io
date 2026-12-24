export const AMEBAD_NAK = 0x15;
export const AMEBAD_ENQ = 0x05;
export const AMEBAD_ACK = 0x06;
export const AMEBAD_SOH_1K = 0x02;
export const AMEBAD_PING = 0x07;
export const AMEBAD_CMD_RESET = 0x04;
export const AMEBAD_CMD_ERASE = 0x17;
export const AMEBAD_CMD_FLASH_MODE = 0x26;
export const AMEBAD_FLASH_SECTOR_SIZE = 4096;
export const AMEBAD_DEFAULT_FLASH_SIZE = 0x200000;
export const AMEBAD_BLOCK_SIZE = 1024;

export const AMEBAD_BAUD_CODES = {
  115200: 0x00,
  230400: 0x02,
  460800: 0x05,
  921600: 0x08,
  1444400: 0x17,
  1500000: 0x18,
};

/**
 * Builds a single 1032-byte AmebaD UART download block:
 * [0x02, blk, ~blk, addr_le(4), payload(1024 padded with 0xFF), checksum(1)]
 */
export function buildAmebaDBlock(blockNumber, address, payloadChunk) {
  const packet = new Uint8Array(1032);
  packet[0] = AMEBAD_SOH_1K;
  packet[1] = blockNumber & 0xff;
  packet[2] = (~blockNumber) & 0xff;

  packet[3] = address & 0xff;
  packet[4] = (address >>> 8) & 0xff;
  packet[5] = (address >>> 16) & 0xff;
  packet[6] = (address >>> 24) & 0xff;

  packet.fill(0xff, 7, 1031);
  const copyLen = Math.min(payloadChunk.length, AMEBAD_BLOCK_SIZE);
  packet.set(payloadChunk.subarray(0, copyLen), 7);

  // Realtek uint8_checksum: start at 0xFF and sum bytes 0..1030 (includes address bytes 3..6)
  let sum = 0xff;
  for (let i = 0; i < 1031; i++) {
    sum = (sum + packet[i]) & 0xff;
  }
  packet[1031] = sum;

  return packet;
}

export function detectAmebaDNakStream(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 2) return false;
  let nakCount = 0;
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === AMEBAD_NAK) {
      nakCount++;
    }
  }
  return nakCount >= 2;
}


export function buildAmebaDEraseCommand(flashOffset, sizeBytes) {
  const rawOffset = Number(flashOffset) >>> 0;
  const normalizedOffset = rawOffset >= 0x08000000 ? rawOffset - 0x08000000 : rawOffset;
  const sectors = Math.max(1, Math.ceil(Number(sizeBytes) / AMEBAD_FLASH_SECTOR_SIZE));
  const frame = new Uint8Array(6);
  frame[0] = AMEBAD_CMD_ERASE;
  frame[1] = normalizedOffset & 0xff;
  frame[2] = (normalizedOffset >> 8) & 0xff;
  frame[3] = (normalizedOffset >> 16) & 0xff;
  frame[4] = sectors & 0xff;
  frame[5] = (sectors >> 8) & 0xff;
  return frame;
}

/**
 * Normalizes a BW16 / AmebaD firmware offset to its XIP flash address (0x08000000+).
 * Allows custom files specified as either 0x0 or 0x08000000 to write to SPI flash.
 */
export function normalizeAmebaFlashAddress(offset) {
  const raw = Number(offset) >>> 0;
  return raw >= 0x08000000 ? raw : (0x08000000 + raw) >>> 0;
}

export function buildBaudNegotiationFrame(baudRate) {
  const code = AMEBAD_BAUD_CODES[baudRate];
  if (code === undefined) {
    throw new Error(`Unsupported AmebaD baud rate: ${baudRate}`);
  }
  return new Uint8Array([AMEBAD_ENQ, code]);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Realtek AmebaD / BW16 Web Serial adapter.
 */
export class AmebaDSerialAdapter {
  constructor(port, logger) {
    this.port = port;
    this.logger = logger;
    this.isOpen = false;
    this.currentBaudRate = 115200;
    this.reader = null;
    this.pendingRead = null;
  }

  async open(baudRate = 115200) {
    await this.port.open({ baudRate, bufferSize: 65536 });
    this.isOpen = true;
    this.currentBaudRate = baudRate;
    this.reader = this.port.readable ? this.port.readable.getReader() : null;
    this.pendingRead = null;
  }

  async close() {
    if (this.reader) {
      try {
        await this.reader.cancel();
      } catch {
        // ignore
      }
      try {
        this.reader.releaseLock();
      } catch {
        // ignore
      }
      this.reader = null;
      this.pendingRead = null;
    }
    if (this.isOpen) {
      try {
        await this.port.close();
      } catch {
        // Ignore close errors if port already disconnected
      }
      this.isOpen = false;
    }
  }

  async attemptAutoDownloadMode(sequence = 'A') {
    if (typeof this.port.setSignals !== 'function') return;
    try {
      if (sequence === 'A') {
        this.logger.log('info', 'Attempting BW16 / AmebaD auto-download (sequence A)...');
        await this.port.setSignals({ dataTerminalReady: false, requestToSend: true });
        await sleep(80);
        await this.port.setSignals({ dataTerminalReady: true, requestToSend: false });
        await sleep(120);
        await this.port.setSignals({ dataTerminalReady: false, requestToSend: false });
        await sleep(80);
      } else {
        this.logger.log('info', 'Attempting BW16 / AmebaD auto-download (sequence B)...');
        // Hold BURN/LOG_TX (DTR) asserted while pulsing EN/RST (RTS)
        await this.port.setSignals({ dataTerminalReady: true, requestToSend: false });
        await sleep(60);
        await this.port.setSignals({ dataTerminalReady: true, requestToSend: true });
        await sleep(120);
        await this.port.setSignals({ dataTerminalReady: true, requestToSend: false });
        await sleep(160);
        await this.port.setSignals({ dataTerminalReady: false, requestToSend: false });
        await sleep(80);
      }
    } catch {
      // Some USB-UART adapters do not expose setSignals
    }
  }

  async rebootDevice() {
    if (typeof this.port.setSignals !== 'function') return;
    try {
      this.logger.log('info', 'Restarting BW16 / AmebaD via RTS pulse...');
      await this.port.setSignals({ dataTerminalReady: false, requestToSend: true });
      await sleep(150);
      await this.port.setSignals({ dataTerminalReady: false, requestToSend: false });
      await sleep(100);
      this.logger.log('success', 'Device restart signal sent.');
    } catch {
      this.logger.log('warn', 'Could not pulse RTS; press the physical RST button to reboot.');
    }
  }

  async readBytesWithTimeout(timeoutMs = 1500, minBytes = 2) {
    if (!this.reader && this.port.readable) {
      this.reader = this.port.readable.getReader();
    }
    if (!this.reader) {
      return new Uint8Array(0);
    }

    const collected = [];
    const deadline = Date.now() + timeoutMs;

    while (collected.length < minBytes) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;

      if (!this.pendingRead) {
        this.pendingRead = this.reader.read();
      }

      const timeoutPromise = new Promise((resolve) =>
        setTimeout(() => resolve({ timedOut: true }), remaining)
      );
      const res = await Promise.race([this.pendingRead, timeoutPromise]);

      if (res && res.timedOut) {
        // Keep pendingRead alive without canceling the stream
        break;
      }

      this.pendingRead = null;
      if (!res || res.done || !res.value) break;
      for (let i = 0; i < res.value.length; i++) {
        collected.push(res.value[i]);
      }
    }

    return new Uint8Array(collected);
  }

  async writeBytes(data) {
    const writer = this.port.writable.getWriter();
    try {
      await writer.write(data);
    } finally {
      writer.releaseLock();
    }
  }

  async probeDownloadMode() {
    await this.attemptAutoDownloadMode('A');
    this.logger.log('info', 'Probing for Realtek AmebaD (BW16 / RTL8720DN) UART download heartbeat (0x15)...');
    let sample = await this.readBytesWithTimeout(1500, 3);
    if (detectAmebaDNakStream(sample)) {
      this.logger.log('success', 'AmebaD ROM download mode detected (sequence A, 0x15 NAK active).');
      return true;
    }

    await this.attemptAutoDownloadMode('B');
    sample = await this.readBytesWithTimeout(1800, 3);
    if (detectAmebaDNakStream(sample)) {
      this.logger.log('success', 'AmebaD ROM download mode detected (sequence B, 0x15 NAK active).');
      return true;
    }

    this.logger.log(
      'warn',
      'No AmebaD 0x15 download heartbeat detected. Standard AI-Thinker BW16 boards lack auto-reset hardware and require holding BURN while pressing RST on D0/D1 UART.'
    );
    return false;
  }

  async waitForAck(timeoutMs = 3000) {
    const rxSeen = [];
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const resp = await this.readBytesWithTimeout(Math.max(150, deadline - Date.now()), 1);
      if (resp.length === 0) break;
      for (let i = 0; i < resp.length; i++) rxSeen.push(resp[i]);
      if (resp.includes(AMEBAD_ACK)) {
        return { ok: true, rxSeen };
      }
      if (!resp.every((b) => b === AMEBAD_NAK)) {
        break;
      }
    }
    return { ok: false, rxSeen };
  }

  async sendImageBlocks(imageData, baseAddress, onProgress) {
    const totalBytes = imageData.length;
    const totalBlocks = Math.ceil(totalBytes / AMEBAD_BLOCK_SIZE);

    this.logger.log('info', 'Sending CMD_XMD (0x07) to start AmebaD XMODEM transfer...');
    await this.writeBytes(new Uint8Array([AMEBAD_PING]));
    const xmdStart = await this.waitForAck(3000);
    if (!xmdStart.ok) {
      const hex = xmdStart.rxSeen.length
        ? xmdStart.rxSeen.slice(0, 8).map((b) => `0x${b.toString(16).padStart(2, '0')}`).join(' ')
        : 'none';
      throw new Error(`AmebaD did not ACK CMD_XMD (0x07) (rx: ${hex}).`);
    }

    for (let idx = 0; idx < totalBlocks; idx++) {
      const offset = idx * AMEBAD_BLOCK_SIZE;
      const chunk = imageData.subarray(offset, offset + AMEBAD_BLOCK_SIZE);
      const blockNumber = (idx + 1) & 0xff;
      const packet = buildAmebaDBlock(blockNumber, baseAddress + offset, chunk);

      let acked = false;
      let lastRx = [];
      for (let attempt = 0; attempt < 3; attempt++) {
        await this.writeBytes(packet);
        const rxSeen = [];
        const deadline = Date.now() + 2500;
        while (Date.now() < deadline) {
          const resp = await this.readBytesWithTimeout(Math.max(150, deadline - Date.now()), 1);
          if (resp.length === 0) break;
          for (let i = 0; i < resp.length; i++) rxSeen.push(resp[i]);
          if (resp.includes(AMEBAD_ACK)) {
            acked = true;
            break;
          }
          // Ignore stale 0x15 NAK heartbeat bytes already in flight before this block
          if (!resp.every((b) => b === AMEBAD_NAK)) {
            break;
          }
        }
        lastRx = rxSeen;
        if (acked) break;
        const hexPreview = rxSeen.length
          ? rxSeen.slice(0, 8).map((b) => `0x${b.toString(16).padStart(2, '0')}`).join(' ')
          : 'none';
        this.logger.log(
          'warn',
          `Block ${idx + 1}/${totalBlocks} retry (${attempt + 1}/3) — rx: ${hexPreview}`
        );
      }

      if (!acked) {
        const hexPreview = lastRx.length
          ? lastRx.slice(0, 8).map((b) => `0x${b.toString(16).padStart(2, '0')}`).join(' ')
          : 'none';
        throw new Error(
          `AmebaD block ${idx + 1} failed: did not receive 0x06 ACK (rx: ${hexPreview}).`
        );
      }

      const written = Math.min(offset + chunk.length, totalBytes);
      if (onProgress) {
        onProgress(written, totalBytes);
      }
    }

  }

  async initFlashloader(flashloaderData, onUploadProgress) {
    this.logger.log('info', 'Uploading AmebaD flashloader to SRAM (0x00082000)...');
    await this.sendImageBlocks(flashloaderData, 0x00082000, onUploadProgress);

    this.logger.log('info', 'Starting AmebaD SRAM flashloader (CMD_RESET 0x04)...');
    await this.writeBytes(new Uint8Array([AMEBAD_CMD_RESET]));
    const resetSync = await this.readBytesWithTimeout(2000, 1);
    if (resetSync.length === 0) {
      throw new Error('AmebaD SRAM flashloader did not respond after CMD_RESET (0x04).');
    }

    this.logger.log('info', 'Initializing SPI flash controller (CMD_FLASH_MODE 0x26)...');
    await this.writeBytes(new Uint8Array([AMEBAD_CMD_FLASH_MODE, 0x01, 0x01, 0x00]));
    const modeAck = await this.readBytesWithTimeout(2000, 1);
    if (modeAck.length === 0 || (!modeAck.includes(AMEBAD_ACK) && !modeAck.includes(AMEBAD_NAK))) {
      throw new Error('AmebaD flash controller initialization (0x26) was not acknowledged.');
    }
  }

  async eraseFlashRange(
    flashloaderData,
    startOffset = 0,
    totalSizeBytes = AMEBAD_DEFAULT_FLASH_SIZE,
    onProgress
  ) {
    if (onProgress) onProgress(5, 'Uploading AmebaD flashloader...');
    await this.initFlashloader(flashloaderData, (written, total) => {
      if (onProgress && total > 0) {
        const pct = 5 + Math.round((written / total) * 20);
        onProgress(pct, 'Uploading AmebaD flashloader...');
      }
    });

    const chunkBytes = 64 * AMEBAD_FLASH_SECTOR_SIZE; // 256 KB per erase command
    const totalChunks = Math.ceil(totalSizeBytes / chunkBytes);

    for (let i = 0; i < totalChunks; i++) {
      const offset = startOffset + i * chunkBytes;
      const size = Math.min(chunkBytes, totalSizeBytes - i * chunkBytes);
      const cmd = buildAmebaDEraseCommand(offset, size);

      await this.writeBytes(cmd);
      const ack = await this.readBytesWithTimeout(20000, 1);
      if (ack.length === 0 || (!ack.includes(AMEBAD_ACK) && !ack.includes(AMEBAD_NAK))) {
        const hex = ack.length
          ? Array.from(ack).slice(0, 8).map((b) => `0x${b.toString(16).padStart(2, '0')}`).join(' ')
          : 'none';
        throw new Error(
          `AmebaD erase failed at offset 0x${offset.toString(16)} (no ACK received, rx: ${hex}).`
        );
      }

      const pct = 25 + Math.round(((i + 1) / totalChunks) * 75);
      const status = `Erasing BW16 flash (${Math.min(100, pct)}%)...`;
      if (onProgress) onProgress(Math.min(100, pct), status);
    }

    this.logger.log(
      'success',
      `BW16 full flash erase complete (${Math.round(totalSizeBytes / 1024)} KB wiped).`
    );
    if (onProgress) onProgress(100, 'Full flash erase complete');
  }

  async eraseRangeWithActiveLoader(startOffset, totalSizeBytes, onProgress) {
    const chunkBytes = 64 * AMEBAD_FLASH_SECTOR_SIZE; // 256 KB per erase command
    const totalChunks = Math.ceil(totalSizeBytes / chunkBytes);

    for (let i = 0; i < totalChunks; i++) {
      const offset = startOffset + i * chunkBytes;
      const size = Math.min(chunkBytes, totalSizeBytes - i * chunkBytes);
      const cmd = buildAmebaDEraseCommand(offset, size);

      await this.writeBytes(cmd);
      const ack = await this.readBytesWithTimeout(20000, 1);
      if (ack.length === 0 || (!ack.includes(AMEBAD_ACK) && !ack.includes(AMEBAD_NAK))) {
        const hex = ack.length
          ? Array.from(ack).slice(0, 8).map((b) => `0x${b.toString(16).padStart(2, '0')}`).join(' ')
          : 'none';
        throw new Error(
          `AmebaD erase failed at offset 0x${offset.toString(16)} (no ACK received, rx: ${hex}).`
        );
      }

      const pct = Math.round(((i + 1) / totalChunks) * 100);
      if (onProgress) onProgress(Math.min(100, pct), `Erasing BW16 flash (${Math.min(100, pct)}%)...`);
    }
  }
}

export function normalizeMacAddress(raw) {
  const hex = String(raw || '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  if (hex.length !== 12) return null;
  return hex.match(/.{2}/g).join(':');
}

export function parseAmebaNormalBootOutput(text) {
  const src = String(text || '');
  let wifiMac = null;
  let bleMac = null;
  let arch = null;

  const archMatch = src.match(/arch\s*[:=]\s*([A-Za-z0-9_-]+)/i);
  if (archMatch) {
    arch = archMatch[1].toUpperCase();
  }

  const wifiMatch = src.match(/wifi_mac\s*[:=]\s*([0-9a-fA-F:-]{12,17})/i);
  if (wifiMatch) {
    wifiMac = normalizeMacAddress(wifiMatch[1]);
  }

  const bleMatch = src.match(/ble_mac\s*[:=]\s*([0-9a-fA-F:-]{12,17})/i);
  if (bleMatch) {
    bleMac = normalizeMacAddress(bleMatch[1]);
  }

  if (!wifiMac) {
    // Match ATW? output or generic colon-separated MAC in boot/AT log
    const colonMac = src.match(/\b([0-9a-fA-F]{2}(?::[0-9a-fA-F]{2}){5})\b/);
    if (colonMac) {
      wifiMac = normalizeMacAddress(colonMac[1]);
    }
  }

  return { wifiMac, bleMac, arch };
}
