export const AMEBAD_NAK = 0x15;
export const AMEBAD_ENQ = 0x05;
export const AMEBAD_ACK = 0x06;
export const AMEBAD_SOH_1K = 0x02;
export const AMEBAD_PING = 0x07;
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

  let sum = 0;
  for (let i = 7; i < 1031; i++) {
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
  }

  async open(baudRate = 115200) {
    await this.port.open({ baudRate, bufferSize: 65536 });
    this.isOpen = true;
    this.currentBaudRate = baudRate;
  }

  async close() {
    if (this.isOpen) {
      try {
        await this.port.close();
      } catch {
        // Ignore close errors if port already disconnected
      }
      this.isOpen = false;
    }
  }

  async attemptAutoDownloadMode() {
    if (typeof this.port.setSignals !== 'function') return;
    try {
      this.logger.log('info', 'Attempting BW16 / AmebaD DTR/RTS auto-download reset sequence...');
      await this.port.setSignals({ dataTerminalReady: false, requestToSend: true });
      await sleep(80);
      await this.port.setSignals({ dataTerminalReady: true, requestToSend: false });
      await sleep(120);
      await this.port.setSignals({ dataTerminalReady: false, requestToSend: false });
      await sleep(80);
    } catch {
      // Some USB-UART adapters do not expose setSignals
    }
  }

  async readBytesWithTimeout(timeoutMs = 1500, minBytes = 2) {
    const reader = this.port.readable.getReader();
    const collected = [];
    const timer = setTimeout(() => {
      reader.cancel().catch(() => {});
    }, timeoutMs);

    try {
      while (collected.length < minBytes) {
        const { value, done } = await reader.read();
        if (done || !value) break;
        for (let i = 0; i < value.length; i++) {
          collected.push(value[i]);
        }
      }
    } finally {
      clearTimeout(timer);
      reader.releaseLock();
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
    await this.attemptAutoDownloadMode();
    this.logger.log('info', 'Probing for Realtek AmebaD (BW16 / RTL8720DN) UART download heartbeat (0x15)...');
    const sample = await this.readBytesWithTimeout(1800, 3);
    if (detectAmebaDNakStream(sample)) {
      this.logger.log('success', 'AmebaD ROM download mode detected (0x15 NAK stream active).');
      return true;
    }
    this.logger.log(
      'warn',
      'No AmebaD 0x15 download heartbeat detected. Standard AI-Thinker BW16 boards lack auto-reset hardware and require holding BURN while pressing RST on D0/D1 UART.'
    );
    return false;
  }

  async sendImageBlocks(imageData, baseAddress, onProgress) {
    const totalBytes = imageData.length;
    const totalBlocks = Math.ceil(totalBytes / AMEBAD_BLOCK_SIZE);

    for (let idx = 0; idx < totalBlocks; idx++) {
      const offset = idx * AMEBAD_BLOCK_SIZE;
      const chunk = imageData.subarray(offset, offset + AMEBAD_BLOCK_SIZE);
      const blockNumber = (idx + 1) & 0xff;
      const packet = buildAmebaDBlock(blockNumber, baseAddress + offset, chunk);

      let acked = false;
      for (let attempt = 0; attempt < 3; attempt++) {
        await this.writeBytes(packet);
        const resp = await this.readBytesWithTimeout(2000, 1);
        if (resp.length > 0 && resp[0] === AMEBAD_ACK) {
          acked = true;
          break;
        }
        this.logger.log('warn', `Block ${idx + 1}/${totalBlocks} retry (${attempt + 1}/3)...`);
      }

      if (!acked) {
        throw new Error(`AmebaD block ${idx + 1} failed: did not receive 0x06 ACK.`);
      }

      const written = Math.min(offset + chunk.length, totalBytes);
      if (onProgress) {
        onProgress(written, totalBytes);
      }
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
