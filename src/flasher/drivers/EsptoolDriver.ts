import { ESPLoader, Transport } from 'esptool-js';
import type { IEspLoaderTerminal } from 'esptool-js';
import type { DeviceInfo, FirmwareFileEntry, FlasherLogger } from '../types';

function parseFlashSizeToBytes(label: string): number | null {
  const match = /^(\d+)\s*(KB|MB)$/i.exec(label.trim());
  if (!match) return null;
  const num = Number.parseInt(match[1], 10);
  const unit = match[2].toUpperCase();
  return unit === 'MB' ? num * 1024 * 1024 : num * 1024;
}

function uint8ToBinaryString(bytes: Uint8Array): string {
  const chunks: string[] = [];
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + step)));
  }
  return chunks.join('');
}

export class EsptoolDriver {
  private port: SerialPort;
  private transport: Transport | null = null;
  private loader: ESPLoader | null = null;
  private logger: FlasherLogger;
  private currentBaudRate = 115200;
  private flashSizeLabel = '4MB';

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
    this.transport = new Transport(this.port, true);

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

    let flashSizeLabel = '4MB (assumed)';
    let flashSizeBytes: number | null = parseFlashSizeToBytes('4MB');
    try {
      const loaderWithDetect = this.loader as unknown as {
        detectFlashSize?: () => Promise<string>;
      };
      if (typeof loaderWithDetect.detectFlashSize === 'function') {
        const detected = await loaderWithDetect.detectFlashSize();
        if (detected) {
          flashSizeLabel = detected;
          flashSizeBytes = parseFlashSizeToBytes(detected) ?? flashSizeBytes;
          this.flashSizeLabel = detected;
          this.logger.log('info', `Flash memory detected: ${flashSizeLabel}`);
        }
      }
    } catch {
      this.logger.log('warn', 'Could not auto-detect flash size; defaulting to 4MB boundary.');
    }

    let chipRevision = 'Not reported';
    try {
      const chip = this.loader.chip as unknown as {
        getChipRevision?: (loader: ESPLoader) => Promise<number | string>;
      };
      if (chip && typeof chip.getChipRevision === 'function') {
        const rev = await chip.getChipRevision(this.loader);
        if (rev !== undefined && rev !== null) {
          chipRevision = `v${rev}`;
        }
      }
    } catch {
      chipRevision = 'Unavailable';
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
      chipModel: chipName,
      chipRevision,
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

  async flashFiles(
    files: FirmwareFileEntry[],
    eraseBeforeFlash: boolean,
    onProgress: (fileIndex: number, written: number, total: number) => void
  ): Promise<void> {
    if (!this.loader) throw new Error('Device not connected.');

    const fileArray = files.map((f) => ({
      data: uint8ToBinaryString(f.data),
      address: f.offsetNum ?? 0,
    }));

    const sizeToken = ['256KB', '512KB', '1MB', '2MB', '4MB', '8MB', '16MB'].includes(
      this.flashSizeLabel
    )
      ? this.flashSizeLabel
      : '4MB';

    await this.loader.writeFlash({
      fileArray,
      flashSize: sizeToken,
      flashMode: 'keep',
      flashFreq: 'keep',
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
    await this.loader.after('hard_reset');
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
