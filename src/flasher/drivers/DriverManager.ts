import { EsptoolDriver } from './EsptoolDriver';
import { AMEBAD_DEFAULT_FLASH_SIZE, AmebaDSerialAdapter, normalizeAmebaFlashAddress, parseAmebaNormalBootOutput } from './amebadProtocol.mjs';
import type {
  ChipFamily,
  DeviceInfo,
  FirmwareFileEntry,
  FlasherLogger,
} from '../types';

export type TargetPlatformHint = 'espressif' | 'realtek-amebad';

function formatPortLabel(port: SerialPort): string {
  try {
    const info = port.getInfo();
    if (info.usbVendorId !== undefined) {
      const vid = info.usbVendorId.toString(16).padStart(4, '0');
      const pid = (info.usbProductId || 0).toString(16).padStart(4, '0');
      return `USB VID:0x${vid} PID:0x${pid}`;
    }
  } catch {
    // ignore
  }
  return 'Web Serial Port';
}

export class DriverManager {
  private espDriver: EsptoolDriver | null = null;
  private amebaDriver: AmebaDSerialAdapter | null = null;
  private activeFamily: ChipFamily = 'unsupported';
  private port: SerialPort | null = null;
  private logger: FlasherLogger;
  private cachedAmebaFlashloader: Uint8Array | null = null;

  constructor(logger: FlasherLogger) {
    this.logger = logger;
  }

  async connect(
    port: SerialPort,
    platformHint: TargetPlatformHint = 'espressif',
    initialBaudRate = 115200
  ): Promise<DeviceInfo> {
    this.port = port;

    if (platformHint === 'espressif') {
      try {
        this.logger.log('info', 'Initializing Espressif bootloader probe...');
        const esp = new EsptoolDriver(port, this.logger);
        const info = await esp.connect(initialBaudRate);
        this.espDriver = esp;
        this.activeFamily = 'espressif';
        return info;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.log('warn', `Espressif bootloader probe did not sync: ${msg}`);
        try {
          if (port.readable || port.writable) {
            await port.close();
          }
        } catch {
          // ignore
        }
        return {
          connected: true,
          family: 'unsupported',
          chipModel: 'Unidentified / No Bootloader Sync',
          chipRevision: 'N/A',
          macAddress: 'N/A',
          psramLabel: 'N/A',
          flashSizeBytes: null,
          flashSizeLabel: 'Not Detected',
          bootloaderStatus: 'Failed to enter Espressif ROM bootloader',
          currentBaudRate: initialBaudRate,
          compatible: false,
          compatibilityReason:
            'Could not synchronize with Espressif ROM bootloader. Check USB cable (data lines), close other serial monitors, or hold BOOT while pressing EN/RST.',
          portLabel: formatPortLabel(port),
          requiresManualBootloaderNote:
            'Manual Bootloader Entry: Hold the BOOT (GPIO0) button, press and release EN/RST, then release BOOT and reconnect.',
        };
      }
    }

    if (platformHint === 'realtek-amebad') {
      try {
        const ameba = new AmebaDSerialAdapter(port, this.logger);
        await ameba.open(115200);
        const detected = await ameba.probeDownloadMode();
        if (detected) {
          this.amebaDriver = ameba;
          this.activeFamily = 'realtek-amebad';
          return {
            connected: true,
            family: 'realtek-amebad',
            chipModel: 'Realtek RTL8720DN (AmebaD / BW16)',
            chipRevision: 'AmebaD',
            macAddress: 'Run "Read MAC (Normal Boot)"',
            psramLabel: 'Not Reported by ROM Bootloader',
            flashSizeBytes: null,
            flashSizeLabel: 'Not Reported by ROM Bootloader',
            bootloaderStatus: 'UART Download Mode Active (0x15 NAK)',
            currentBaudRate: 115200,
            compatible: true,
            compatibilityReason:
              'AmebaD UART download mode detected. Ready for Full Erase or firmware flashing.',
            portLabel: formatPortLabel(port),
            requiresManualBootloaderNote:
              'Note: Standard AI-Thinker BW16 boards require D0/D1 UART wiring (or D0-D4 / D1-D5 bridge) and holding BURN while pressing RST.',
          };
        }
        await ameba.close();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.log('warn', `AmebaD probe failed: ${msg}`);
      }
    }

    this.activeFamily = 'unsupported';
    return {
      connected: true,
      family: 'unsupported',
      chipModel: 'Unsupported or Unresponsive Target',
      chipRevision: 'N/A',
      macAddress: 'N/A',
      psramLabel: 'N/A',
      flashSizeBytes: null,
      flashSizeLabel: 'Not Detected',
      bootloaderStatus: 'No supported bootloader protocol responded',
      currentBaudRate: initialBaudRate,
      compatible: false,
      compatibilityReason:
        'Target did not respond to the selected bootloader protocol. Flashing is disabled to prevent device damage.',
      portLabel: formatPortLabel(port),
      requiresManualBootloaderNote:
        'Verify board is in Download/Bootloader mode (ESP32: hold BOOT + tap RST; BW16: hold BURN + tap RST on D0/D1 UART).',
    };
  }

  async changeBaudRate(newBaudRate: number): Promise<number> {
    if (this.activeFamily === 'espressif' && this.espDriver) {
      return this.espDriver.changeBaudRate(newBaudRate);
    }
    if (this.activeFamily === 'realtek-amebad') {
      this.logger.log(
        'info',
        `AmebaD initial handshake remains at 115200; high-speed (${newBaudRate}) negotiation occurs during flashloader transfer.`
      );
      return 115200;
    }
    throw new Error('Baud rate change not supported for current device.');
  }


  private async resolveAmebaFlashloaderData(files?: FirmwareFileEntry[]): Promise<Uint8Array> {
    const manual = files?.find((f) => f.role === 'flashloader');
    if (manual) {
      return manual.data;
    }
    if (this.cachedAmebaFlashloader) {
      return this.cachedAmebaFlashloader;
    }

    const sources = [
      '/imgtool_flashloader_amebad.bin',
      'https://raw.githubusercontent.com/Seeed-Studio/ambd_flash_tool/master/imgtool_flashloader_amebad.bin',
    ];

    for (const url of sources) {
      try {
        this.logger.log('info', `Fetching AmebaD SRAM flashloader (${url})...`);
        const resp = await fetch(url);
        if (resp.ok) {
          const buf = new Uint8Array(await resp.arrayBuffer());
          if (buf.length > 1024) {
            this.cachedAmebaFlashloader = buf;
            return buf;
          }
        }
      } catch {
        // Try next source
      }
    }

    throw new Error(
      'Could not automatically fetch imgtool_flashloader_amebad.bin. Check your internet connection or load it manually in Section 2.'
    );
  }

  async eraseAll(
    onProgress?: (percent: number, status: string) => void,
    files?: FirmwareFileEntry[],
    eraseSizeBytes: number = AMEBAD_DEFAULT_FLASH_SIZE
  ): Promise<void> {
    if (this.activeFamily === 'espressif' && this.espDriver) {
      return this.espDriver.eraseAll(onProgress);
    }
    if (this.activeFamily === 'realtek-amebad' && this.amebaDriver) {
      const flashloaderData = await this.resolveAmebaFlashloaderData(files);
      return this.amebaDriver.eraseFlashRange(
        flashloaderData,
        0,
        eraseSizeBytes,
        onProgress
      );
    }
    throw new Error('Full chip erase is not supported for the current target.');
  }

  async readFlash(
    startAddress: number,
    sizeBytes: number,
    onProgress?: (readBytes: number, totalBytes: number) => void
  ): Promise<Uint8Array> {
    if (this.activeFamily === 'espressif' && this.espDriver) {
      return this.espDriver.readFlash(startAddress, sizeBytes, onProgress);
    }
    throw new Error(
      'Firmware extraction over Web Serial is currently supported only on Espressif targets via esptool-js.'
    );
  }

  async flashFiles(
    files: FirmwareFileEntry[],
    eraseBeforeFlash: boolean,
    onProgress: (fileIndex: number, written: number, total: number) => void,
    eraseSizeBytes: number = AMEBAD_DEFAULT_FLASH_SIZE
  ): Promise<void> {
    if (this.activeFamily === 'espressif' && this.espDriver) {
      return this.espDriver.flashFiles(files, eraseBeforeFlash, onProgress);
    }
    if (this.activeFamily === 'realtek-amebad' && this.amebaDriver) {
      const images = files.filter((f) => f.role !== 'flashloader');
      const flashloaderData = await this.resolveAmebaFlashloaderData(files);

      this.logger.log('info', 'Uploading AmebaD SRAM flashloader...');
      await this.amebaDriver.initFlashloader(
        flashloaderData,
        (w: number, t: number) => onProgress(0, w, t)
      );

      if (eraseBeforeFlash) {
        let maxEnd = 0;
        for (const img of images) {
          const relOffset = normalizeAmebaFlashAddress(img.offsetNum ?? 0) - 0x08000000;
          maxEnd = Math.max(maxEnd, relOffset + img.data.length);
        }
        const effectiveEraseBytes = Math.max(
          eraseSizeBytes,
          Math.ceil(maxEnd / 4096) * 4096
        );
        const mb = (effectiveEraseBytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '');
        this.logger.log('info', `Erasing BW16 firmware region (${mb} MB)...`);
        await this.amebaDriver.eraseRangeWithActiveLoader(0, effectiveEraseBytes);
        this.logger.log('success', `Erased ${mb} MB flash region.`);
      }

      for (let i = 0; i < images.length; i++) {
        const img = images[i];
        const targetAddr = normalizeAmebaFlashAddress(img.offsetNum ?? 0);
        this.logger.log(
          'info',
          `Writing AmebaD image ${img.fileName} at 0x${targetAddr.toString(16)} (${img.offsetHex})...`
        );
        await this.amebaDriver.sendImageBlocks(
          img.data,
          targetAddr,
          (w: number, t: number) => onProgress(i, w, t)
        );
      }
      this.logger.log('success', 'AmebaD image transfer complete.');
      await this.amebaDriver.rebootDevice();
      return;
    }
    throw new Error('Cannot flash: connected device is not supported.');
  }

  async resetDevice(): Promise<void> {
    if (this.activeFamily === 'espressif' && this.espDriver) {
      return this.espDriver.resetDevice();
    }
    if (this.activeFamily === 'realtek-amebad' && this.amebaDriver) {
      return this.amebaDriver.rebootDevice();
    }
    throw new Error('Software reset is not supported for this target; press the physical RST button.');
  }

  async disconnect(): Promise<void> {
    if (this.espDriver) {
      await this.espDriver.disconnect();
      this.espDriver = null;
    }
    if (this.amebaDriver) {
      await this.amebaDriver.close();
      this.amebaDriver = null;
    }
    if (this.port) {
      try {
        if (this.port.readable || this.port.writable) {
          await this.port.close();
        }
      } catch {
        // ignore
      }
      this.port = null;
    }
    this.activeFamily = 'unsupported';
  }
}

export async function readAmebaNormalBootMac(
  port: SerialPort,
  logger: FlasherLogger
): Promise<{ wifiMac: string | null; bleMac: string | null; arch: string | null; portLabel: string }> {
  const portLabel = formatPortLabel(port);
  if (port.readable || port.writable) {
    try {
      await port.close();
    } catch {
      // ignore
    }
  }

  await port.open({ baudRate: 115200 });
  logger.log(
    'info',
    'Opened serial port at 115200 bps for Normal-Boot MAC read. Tap RST (without holding BURN) if your board does not auto-reset...'
  );

  let buffer = '';
  let wifiMac: string | null = null;
  let bleMac: string | null = null;
  let arch: string | null = null;

  const reader = port.readable ? port.readable.getReader() : null;
  const writer = port.writable ? port.writable.getWriter() : null;
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  try {
    // Pulse RTS briefly to trigger reset on auto-reset BW16-TypeC boards
    if (typeof port.setSignals === 'function') {
      try {
        await port.setSignals({ dataTerminalReady: false, requestToSend: true });
        await new Promise((r) => setTimeout(r, 80));
        await port.setSignals({ dataTerminalReady: false, requestToSend: false });
      } catch {
        // ignore if signals unsupported
      }
    }

    const startTime = Date.now();
    let sentAtQuery = false;

    const readLoop = async () => {
      if (!reader) return;
      while (Date.now() - startTime < 3600) {
        const elapsed = Date.now() - startTime;
        if (!sentAtQuery && elapsed >= 650 && writer) {
          sentAtQuery = true;
          try {
            await writer.write(encoder.encode('\r\nATW?\r\n'));
            await new Promise((r) => setTimeout(r, 120));
            await writer.write(encoder.encode('AT+WGETMAC?\r\n'));
          } catch {
            // ignore write errors
          }
        }

        const timeoutPromise = new Promise<{ value?: Uint8Array; done: boolean }>((resolve) =>
          setTimeout(() => resolve({ done: false, value: undefined }), 250)
        );
        const result = await Promise.race([reader.read(), timeoutPromise]);
        if (result.done) break;
        if (result.value && result.value.length > 0) {
          const chunk = decoder.decode(result.value, { stream: true });
          buffer += chunk;
          const parsed = parseAmebaNormalBootOutput(buffer);
          if (parsed.wifiMac) wifiMac = parsed.wifiMac;
          if (parsed.bleMac) bleMac = parsed.bleMac;
          if (parsed.arch) arch = parsed.arch;
          if (wifiMac && bleMac) {
            break;
          }
        }
      }
    };

    await readLoop();
  } finally {
    if (reader) {
      try {
        await reader.cancel();
      } catch {
        // ignore
      }
      try {
        reader.releaseLock();
      } catch {
        // ignore
      }
    }
    if (writer) {
      try {
        writer.releaseLock();
      } catch {
        // ignore
      }
    }
    try {
      await port.close();
    } catch {
      // ignore
    }
  }

  return { wifiMac, bleMac, arch, portLabel };
}
