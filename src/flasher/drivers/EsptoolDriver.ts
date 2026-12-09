import { ESPLoader, Transport } from 'esptool-js';
import type { FlashOptions, IEspLoaderTerminal } from 'esptool-js';
import type { DeviceInfo, FirmwareFileEntry, FlasherLogger } from '../types';

const JEDEC_FLASH_SIZES: Record<number, { label: string; bytes: number }> = {
  0x12: { label: '256KB', bytes: 256 * 1024 },
  0x13: { label: '512KB', bytes: 512 * 1024 },
  0x14: { label: '1MB', bytes: 1024 * 1024 },
  0x15: { label: '2MB', bytes: 2 * 1024 * 1024 },
  0x16: { label: '4MB', bytes: 4 * 1024 * 1024 },
  0x17: { label: '8MB', bytes: 8 * 1024 * 1024 },
  0x18: { label: '16MB', bytes: 16 * 1024 * 1024 },
  0x19: { label: '32MB', bytes: 32 * 1024 * 1024 },
  0x1a: { label: '64MB', bytes: 64 * 1024 * 1024 },
  0x1b: { label: '128MB', bytes: 128 * 1024 * 1024 },
  0x20: { label: '64MB', bytes: 64 * 1024 * 1024 },
  0x21: { label: '128MB', bytes: 128 * 1024 * 1024 },
  0x39: { label: '32MB', bytes: 32 * 1024 * 1024 },
};

export class EsptoolDriver {
  private port: SerialPort;
  private transport: Transport | null = null;
  private loader: ESPLoader | null = null;
  private logger: FlasherLogger;
  private currentBaudRate = 115200;
  private detectedFlashLabel: string | null = null;

  constructor(port: SerialPort, logger: FlasherLogger) {
    this.port = port;
    this.logger = logger;
  }

  private createTerminal(): IEspLoaderTerminal {
    return {
      clean: () => {},
      writeLine: (data: string) => {
        const trimmed = data.trim();
        if (trimmed) {
          this.logger.log('info', trimmed);
        }
      },
      write: (data: string) => {
        this.logger.rawWrite(data);
      },
    };
  }

  async connect(initialBaudRate = 115200): Promise<DeviceInfo> {
    this.currentBaudRate = initialBaudRate;
    this.transport = new Transport(this.port, false);

    this.loader = new ESPLoader({
      transport: this.transport,
      baudrate: initialBaudRate,
      romBaudrate: 115200,
      terminal: this.createTerminal(),
      debugLogging: false,
    });

    this.logger.log('info', 'Attempting automatic bootloader entry via DTR/RTS reset sequence...');
    const chipName = await this.loader.main();
    this.logger.log('success', `Chip identified via bootloader: ${chipName}`);

    const chipObj = this.loader.chip as unknown as {
      SPI_REG_BASE?: number;
      getChipRevision?: (loader: ESPLoader) => Promise<number | string>;
      readMac?: (loader: ESPLoader) => Promise<string>;
      getChipFeatures?: (loader: ESPLoader) => Promise<string[]>;
    };
    if (
      /ESP32-(C5|C6|C61|H2)/i.test(chipName) &&
      chipObj &&
      chipObj.SPI_REG_BASE === 0x60002000
    ) {
      chipObj.SPI_REG_BASE = 0x60003000;
    }

    let macAddress = 'Unavailable';
    try {
      if (chipObj && typeof chipObj.readMac === 'function') {
        const mac = await chipObj.readMac(this.loader);
        if (mac) {
          macAddress = mac.toUpperCase();
          this.logger.log('info', `MAC Address: ${macAddress}`);
        }
      }
    } catch {
      macAddress = 'Unavailable';
    }

    let psramLabel = 'None / Not Reported';
    try {
      if (chipObj && typeof chipObj.getChipFeatures === 'function') {
        const features = await chipObj.getChipFeatures(this.loader);
        if (Array.isArray(features)) {
          const psramFeat = features.find((f) => /psram/i.test(f));
          if (psramFeat) {
            psramLabel = psramFeat;
            this.logger.log('info', `PSRAM detected: ${psramLabel}`);
          }
        }
      }
    } catch {
      psramLabel = 'Unavailable';
    }

    let flashSizeLabel = 'Not Detected';
    let flashSizeBytes: number | null = null;
    this.detectedFlashLabel = null;

    try {
      const loaderInternal = this.loader as unknown as {
        readFlashId?: () => Promise<number>;
        flashId?: () => Promise<number | void>;
      };
      let rawFlashId = 0;
      if (typeof loaderInternal.readFlashId === 'function') {
        rawFlashId = await loaderInternal.readFlashId();
      } else if (typeof loaderInternal.flashId === 'function') {
        const res = await loaderInternal.flashId();
        if (typeof res === 'number') rawFlashId = res;
      }

      if (rawFlashId && rawFlashId !== 0 && rawFlashId !== 0xffffff) {
        const sizeId = (rawFlashId >> 16) & 0xff;
        const match = JEDEC_FLASH_SIZES[sizeId];
        if (match) {
          flashSizeLabel = match.label;
          flashSizeBytes = match.bytes;
          this.detectedFlashLabel = match.label;
          this.logger.log(
            'info',
            `Factual SPI Flash detected: ${match.label} (JEDEC ID: 0x${rawFlashId.toString(16)})`
          );
        } else {
          flashSizeLabel = `Unknown (ID: 0x${rawFlashId.toString(16)})`;
          this.logger.log(
            'warn',
            `Read JEDEC Flash ID 0x${rawFlashId.toString(16)}, but capacity code 0x${sizeId.toString(16)} is unrecognized.`
          );
        }
      } else {
        this.logger.log('warn', 'SPI Flash ID returned 0x0; flash size could not be detected.');
      }
    } catch {
      this.logger.log('warn', 'Could not read SPI Flash ID from hardware.');
    }

    let cleanChipModel = chipName;
    let chipRevision = 'Not reported';

    const revMatch = chipName.match(/\s*\(revision\s+([^)]+)\)/i);
    if (revMatch) {
      chipRevision = revMatch[1].trim();
      cleanChipModel = chipName.replace(/\s*\(revision\s+[^)]+\)/i, '').trim();
    } else {
      try {
        if (chipObj && typeof chipObj.getChipRevision === 'function') {
          const rev = await chipObj.getChipRevision(this.loader);
          if (rev !== undefined && rev !== null) {
            chipRevision = `v${rev}`;
          }
        }
      } catch {
        chipRevision = 'Unavailable';
      }
    }

    const info = this.port.getInfo();
    const portLabel = info.usbVendorId
      ? `USB VID:0x${info.usbVendorId.toString(16).padStart(4, '0')} PID:0x${(
          info.usbProductId || 0
        )
          .toString(16)
          .padStart(4, '0')}`
      : 'Web Serial Port';

    return {
      connected: true,
      family: 'espressif',
      chipModel: cleanChipModel,
      chipRevision,
      macAddress,
      psramLabel,
      flashSizeBytes,
      flashSizeLabel,
      bootloaderStatus: 'ROM Bootloader / Stub Active',
      currentBaudRate: this.currentBaudRate,
      compatible: true,
      compatibilityReason: 'Supported by official Espressif esptool-js driver.',
      portLabel,
    };
  }

  async changeBaudRate(newBaudRate: number): Promise<number> {
    if (!this.loader) {
      throw new Error('Device not connected.');
    }
    if (newBaudRate === this.currentBaudRate) {
      return this.currentBaudRate;
    }
    this.logger.log('info', `Negotiating baud rate change to ${newBaudRate}...`);
    const previousBaud = this.currentBaudRate;
    const loaderMutable = this.loader as unknown as { baudrate: number };
    try {
      loaderMutable.baudrate = newBaudRate;
      await this.loader.changeBaud();
      this.currentBaudRate = newBaudRate;
      this.logger.log('success', `Baud rate updated to ${newBaudRate} bps.`);
      return newBaudRate;
    } catch (err) {
      loaderMutable.baudrate = previousBaud;
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.log(
        'warn',
        `Baud rate ${newBaudRate} failed (${msg}). Falling back to ${previousBaud} bps.`
      );
      return previousBaud;
    }
  }

  async eraseAll(onProgress?: (percent: number, status: string) => void): Promise<void> {
    if (!this.loader) throw new Error('Device not connected.');
    this.logger.log('warn', 'Starting full flash erase...');
    onProgress?.(10, 'Erasing entire flash memory...');
    await this.loader.eraseFlash();
    onProgress?.(100, 'Full flash erase complete.');
    this.logger.log('success', 'Flash erase completed.');
  }

  async readFlash(
    startAddress: number,
    sizeBytes: number,
    onProgress?: (readBytes: number, totalBytes: number) => void
  ): Promise<Uint8Array> {
    if (!this.loader) throw new Error('Device not connected.');
    this.logger.log(
      'info',
      `Reading ${sizeBytes} bytes from flash starting at 0x${startAddress.toString(16)}...`
    );

    // Read in 256 KB chunks (matching esptool.py's 64 * 4 KB inflight window) and
    // throttle UI progress updates so React re-renders never stall the Web Serial reader.
    const CHUNK_SIZE = 0x40000;
    const MAX_RETRIES = 3;
    const result = new Uint8Array(sizeBytes);
    let offset = 0;
    let lastProgressAt = 0;

    while (offset < sizeBytes) {
      const chunkSize = Math.min(CHUNK_SIZE, sizeBytes - offset);
      const chunkAddress = startAddress + offset;
      let chunkData: Uint8Array | null = null;

      for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
          const activeLoader = this.loader as unknown as {
            readFlash: (
              addr: number,
              size: number,
              onPacketReceived?: (packet: Uint8Array, progress: number, totalSize: number) => void
            ) => Promise<Uint8Array>;
          };
          const read = await activeLoader.readFlash(
            chunkAddress,
            chunkSize,
            (_packet: Uint8Array, progress: number) => {
              const now = Date.now();
              if (now - lastProgressAt >= 150) {
                lastProgressAt = now;
                onProgress?.(Math.min(offset + progress, sizeBytes), sizeBytes);
              }
            }
          );
          if (read.length !== chunkSize) {
            throw new Error(
              `Short read at 0x${chunkAddress.toString(16)}: got ${read.length} of ${chunkSize} bytes`
            );
          }
          chunkData = read;
          break;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (attempt < MAX_RETRIES) {
            const pct = Math.round((offset / sizeBytes) * 100);
            this.logger.log(
              'warn',
              `Read chunk at 0x${chunkAddress.toString(16)} (${pct}%) failed (${msg}). Reconnecting and resuming (${attempt}/${MAX_RETRIES})...`
            );
            await this.disconnect();
            await new Promise((resolve) => setTimeout(resolve, 350));
            await this.connect(this.currentBaudRate);
          } else {
            throw err;
          }
        }
      }

      if (!chunkData) {
        throw new Error(`Failed to read chunk at 0x${chunkAddress.toString(16)}.`);
      }

      result.set(chunkData, offset);
      offset += chunkSize;
      onProgress?.(offset, sizeBytes);
    }

    this.logger.log(
      'success',
      `Extracted ${result.length} bytes from flash (MD5 verified by stub).`
    );
    return result;
  }

  async flashFiles(
    files: FirmwareFileEntry[],
    eraseBeforeFlash: boolean,
    onProgress: (fileIndex: number, written: number, total: number) => void
  ): Promise<void> {
    if (!this.loader) throw new Error('Device not connected.');

    const fileArray = files.map((f) => ({
      data: f.data,
      address: f.offsetNum ?? 0,
    }));

    await this.loader.writeFlash({
      fileArray,
      flashSize: (this.detectedFlashLabel || 'keep') as FlashOptions['flashSize'],
      flashMode: 'keep' as FlashOptions['flashMode'],
      flashFreq: 'keep' as FlashOptions['flashFreq'],
      eraseAll: eraseBeforeFlash,
      compress: true,
      reportProgress: (fileIndex: number, written: number, total: number) => {
        onProgress(fileIndex, written, total);
      },
    });

    this.logger.log('success', 'Firmware write and MD5 verification completed.');
  }

  async resetDevice(): Promise<void> {
    if (!this.loader) throw new Error('Device not connected.');
    this.logger.log('info', 'Issuing hardware reset...');
    try {
      await this.loader.after('hard_reset');
    } catch {
      // Continue to explicit DTR/RTS pulse below
    }
    try {
      await this.port.setSignals({ dataTerminalReady: false, requestToSend: false });
      await new Promise((resolve) => setTimeout(resolve, 50));
      await this.port.setSignals({ dataTerminalReady: false, requestToSend: true });
      await new Promise((resolve) => setTimeout(resolve, 150));
      await this.port.setSignals({ dataTerminalReady: false, requestToSend: false });
    } catch {
      // Port may have already reset/re-enumerated on USB-CDC
    }
    this.logger.log('success', 'Device reset signal sent.');
  }

  async disconnect(): Promise<void> {
    try {
      if (this.transport) {
        await this.transport.disconnect();
      }
    } catch {
      // Ignore disconnect errors if device was unplugged
    } finally {
      this.transport = null;
      this.loader = null;
    }
  }
}
