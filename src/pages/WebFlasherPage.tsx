import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCopy,
  Cpu,
  Download,
  FolderPlus,
  HardDriveUpload,
  Info,
  Plug,
  PowerOff,
  RotateCcw,
  ShieldAlert,
  Terminal as TerminalIcon,
  Gamepad2,
  Trash2,
} from 'lucide-react';
import { HeroLogo } from '../components/HeroLogo';
import { GhostBordemGame } from '../components/GhostBordemGame';
import { DriverManager, readAmebaNormalBootMac, TargetPlatformHint } from '../flasher/drivers/DriverManager';
import { formatBytes, parseHexOffset, validateFirmwareFiles } from '../flasher/firmwareValidator.mjs';
import { requestUsbSerialPort, useWebUsbSerial } from '../flasher/webusbSerial.mjs';
import {
  buildMergedFirmwareBuffer,
  buildStoreZipBlob,
  findPartitionTableOffset,
  lastNonFFIndex,
  parseEspImageAt,
  parseExtractedStagesFromBuffer,
  parsePartitionTableAt,
  type ExtractedStage,
} from '../flasher/espPartitionParser';
import type {
  DeviceInfo,
  EraseProgress,
  FirmwareFileEntry,
  FlashProgress,
  LogLevel,
  TerminalEntry,
} from '../flasher/types';

const BAUD_RATES = [115200, 230400, 460800, 921600, 1500000];

const INITIAL_DEVICE: DeviceInfo = {
  connected: false,
  family: 'unsupported',
  chipModel: 'Not Connected',
  chipRevision: '—',
  macAddress: '—',
  psramLabel: '—',
  flashSizeBytes: null,
  flashSizeLabel: '—',
  bootloaderStatus: 'Idle',
  currentBaudRate: 115200,
  compatible: false,
  compatibilityReason: 'Connect a microcontroller to probe bootloader compatibility.',
  portLabel: '—',
};

function nowTimestamp(): string {
  const d = new Date();
  return d.toTimeString().split(' ')[0];
}

export const WebFlasherPage: React.FC = () => {
  const isSecure = typeof window !== 'undefined' && window.isSecureContext;
  const hasNativeSerial =
    typeof navigator !== 'undefined' && 'serial' in navigator && isSecure;
  const hasWebUsb =
    typeof navigator !== 'undefined' && 'usb' in navigator && isSecure;
  const usingWebUsb = isSecure && useWebUsbSerial();
  const hasWebSerial = hasNativeSerial || hasWebUsb;

  const [platformHint, setPlatformHint] = useState<TargetPlatformHint>('espressif');
  const [selectedBaud, setSelectedBaud] = useState<number>(115200);
  const [device, setDevice] = useState<DeviceInfo>(INITIAL_DEVICE);
  const [busyOp, setBusyOp] = useState<
    'idle' | 'connecting' | 'erasing' | 'flashing' | 'reading' | 'resetting'
  >('idle');

  const [files, setFiles] = useState<FirmwareFileEntry[]>([]);
  const [eraseBeforeFlash, setEraseBeforeFlash] = useState<boolean>(true);
  const [amebaEraseSizeBytes, setAmebaEraseSizeBytes] = useState<number>(0x200000);
  const [confirmModal, setConfirmModal] = useState<'erase' | 'flash-erase' | null>(null);
  const [flashCompleteModal, setFlashCompleteModal] = useState<boolean>(false);
  const [noSerialGameChoice, setNoSerialGameChoice] = useState<'prompt' | 'playing' | 'dismissed'>('prompt');
  const [flashGameChoice, setFlashGameChoice] = useState<'prompt' | 'playing' | 'dismissed'>('prompt');
  const [extractGameChoice, setExtractGameChoice] = useState<'prompt' | 'playing' | 'dismissed'>('prompt');

  const [extractStartHex, setExtractStartHex] = useState<string>('0x0');
  const [extractSizeHex, setExtractSizeHex] = useState<string>('0x400000');
  const [extractMode, setExtractMode] = useState<'full' | 'smart' | 'range'>('full');
  const [extractIncludeFs, setExtractIncludeFs] = useState<boolean>(false);
  const [extractReport, setExtractReport] = useState<{
    mode: 'full' | 'smart' | 'range';
    filename: string;
    bytes: Uint8Array;
    stages: ExtractedStage[];
  } | null>(null);
  const [extractModalOpen, setExtractModalOpen] = useState<boolean>(false);
  const [selectedStageKeys, setSelectedStageKeys] = useState<Record<string, boolean>>({});
  const [extractProgress, setExtractProgress] = useState<{
    active: boolean;
    percent: number;
    readBytes: number;
    totalBytes: number;
    status: string;
  }>({
    active: false,
    percent: 0,
    readBytes: 0,
    totalBytes: 0,
    status: 'Idle',
  });

  const [eraseProgress, setEraseProgress] = useState<EraseProgress>({
    active: false,
    percent: 0,
    status: 'Idle',
  });
  const [flashProgress, setFlashProgress] = useState<FlashProgress>({
    active: false,
    percent: 0,
    currentFile: '—',
    fileIndex: 0,
    totalFiles: 0,
    writtenBytes: 0,
    totalBytes: 0,
    status: 'Idle',
  });
  const [verifyProgress, setVerifyProgress] = useState<{
    active: boolean;
    percent: number;
    status: string;
  }>({
    active: false,
    percent: 0,
    status: 'Idle',
  });

  const resetAllProgress = () => {
    setEraseProgress({ active: false, percent: 0, status: 'Idle' });
    setFlashProgress({
      active: false,
      percent: 0,
      currentFile: '—',
      fileIndex: 0,
      totalFiles: 0,
      writtenBytes: 0,
      totalBytes: 0,
      status: 'Idle',
    });
    setVerifyProgress({ active: false, percent: 0, status: 'Idle' });
    setExtractProgress({
      active: false,
      percent: 0,
      readBytes: 0,
      totalBytes: 0,
      status: 'Idle',
    });
    setExtractReport(null);
    setExtractModalOpen(false);
    setSelectedStageKeys({});
  };

  const [terminalLogs, setTerminalLogs] = useState<TerminalEntry[]>([
    {
      id: 'init-1',
      timestamp: nowTimestamp(),
      level: 'info',
      message: 'GTR Web Flasher ready. Firmware images are processed strictly in local browser memory.',
    },
  ]);
  const [autoScroll, setAutoScroll] = useState<boolean>(true);

  const terminalBodyRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const driverRef = useRef<DriverManager | null>(null);
  const lastPortRef = useRef<SerialPort | null>(null);

  const appendLog = (level: LogLevel, message: string) => {
    setTerminalLogs((prev) => [
      ...prev.slice(-499),
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        timestamp: nowTimestamp(),
        level,
        message,
      },
    ]);
  };

  useEffect(() => {
    if (autoScroll && terminalBodyRef.current) {
      terminalBodyRef.current.scrollTop = terminalBodyRef.current.scrollHeight;
    }
  }, [terminalLogs, autoScroll]);

  useEffect(() => {
    return () => {
      driverRef.current?.disconnect().catch(() => {});
    };
  }, []);

  const validation = useMemo(() => {
    if (files.length === 0) {
      return { valid: false, errors: [], warnings: [] };
    }
    return validateFirmwareFiles(files, device.flashSizeBytes, device.family);
  }, [files, device.flashSizeBytes, device.family]);

  const handleConnect = async () => {
    if (!hasWebSerial || busyOp !== 'idle') return;
    setBusyOp('connecting');
    try {
      appendLog(
        'info',
        usingWebUsb
          ? 'Requesting Android / WebUSB OTG serial device...'
          : 'Requesting Web Serial port permission from browser...'
      );
      const port = usingWebUsb
        ? await requestUsbSerialPort()
        : await navigator.serial.requestPort();
      lastPortRef.current = port;

      port.addEventListener('disconnect', () => {
        appendLog('error', 'Serial device disconnected unexpectedly.');
        driverRef.current = null;
        setDevice(INITIAL_DEVICE);
        setBusyOp('idle');
        resetAllProgress();
      });

      const manager = new DriverManager({
        log: appendLog,
        rawWrite: (text) => {
          const clean = text.replace(/\r/g, '').trim();
          if (clean) appendLog('info', clean);
        },
      });
      driverRef.current = manager;

      appendLog('info', `Opening serial connection at 115200 bps (${platformHint})...`);
      const info = await manager.connect(port, platformHint, 115200);
      setDevice(info);
      setSelectedBaud(info.currentBaudRate);
      if (info.flashSizeBytes) {
        setExtractSizeHex(`0x${info.flashSizeBytes.toString(16)}`);
      }

      if (info.compatible && selectedBaud !== 115200) {
        const applied = await manager.changeBaudRate(selectedBaud);
        setDevice((prev) => ({ ...prev, currentBaudRate: applied }));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('no port selected') || msg.toLowerCase().includes('cancelled')) {
        appendLog('warn', 'Serial port selection cancelled by user.');
      } else {
        appendLog('error', `Connection error: ${msg}`);
      }
      setDevice(INITIAL_DEVICE);
    } finally {
      setBusyOp('idle');
    }
  };


  const handleReadAmebaMac = async () => {
    if (!hasWebSerial || busyOp !== 'idle') return;
    setBusyOp('reading');
    try {
      if (driverRef.current) {
        await driverRef.current.disconnect();
        driverRef.current = null;
        setDevice((prev) => ({
          ...prev,
          connected: false,
          bootloaderStatus: 'Disconnected for Normal-Boot Read',
        }));
      }
      const port = lastPortRef.current ?? (usingWebUsb ? await requestUsbSerialPort() : await navigator.serial.requestPort());
      lastPortRef.current = port;

      const result = await readAmebaNormalBootMac(port, {
        log: appendLog,
        rawWrite: () => {},
      });

      let formattedMac: string | null = null;
      if (result.wifiMac && result.bleMac) {
        formattedMac = `Wi-Fi: ${result.wifiMac} | BLE: ${result.bleMac}`;
      } else if (result.wifiMac) {
        formattedMac = result.wifiMac;
      } else if (result.bleMac) {
        formattedMac = `BLE: ${result.bleMac}`;
      }

      if (formattedMac) {
        const detectedModel = result.arch
          ? `Realtek ${result.arch} (AmebaD / BW16)`
          : 'Realtek RTL8720DN (AmebaD / BW16)';
        setDevice((prev) => ({
          ...prev,
          family: 'realtek-amebad',
          chipModel: detectedModel,
          chipRevision: 'AmebaD',
          macAddress: formattedMac as string,
          bootloaderStatus: 'Normal Boot (AT / Serial)',
          portLabel: result.portLabel,
        }));
        appendLog('success', `Normal-Boot MAC detected: ${formattedMac}`);
      } else {
        appendLog(
          'warn',
          'No Wi-Fi/BLE MAC detected in normal-boot output (115200 bps). Ensure the board is not in BURN mode and runs firmware that prints boot logs or supports ATW?.'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('no port selected') || msg.toLowerCase().includes('cancelled')) {
        appendLog('warn', 'Serial port selection cancelled by user.');
      } else {
        appendLog('error', `Normal-Boot MAC read failed: ${msg}`);
      }
    } finally {
      setBusyOp('idle');
    }
  };

  const handleDisconnect = async () => {
    if (busyOp === 'erasing' || busyOp === 'flashing' || busyOp === 'reading') return;
    await driverRef.current?.disconnect();
    driverRef.current = null;
    setDevice(INITIAL_DEVICE);
    resetAllProgress();
    appendLog('info', 'Serial port disconnected.');
  };

  const handleBaudChange = async (newBaud: number) => {
    setSelectedBaud(newBaud);
    if (device.connected && device.compatible && driverRef.current && busyOp === 'idle') {
      const actual = await driverRef.current.changeBaudRate(newBaud);
      setDevice((prev) => ({ ...prev, currentBaudRate: actual }));
      setSelectedBaud(actual);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files;
    if (!selected || selected.length === 0) return;

    const added: FirmwareFileEntry[] = [];
    for (let i = 0; i < selected.length; i++) {
      const file = selected[i];
      const buffer = await file.arrayBuffer();
      const data = new Uint8Array(buffer);

      const lower = file.name.toLowerCase();
      let defaultOffset = '0x10000';
      let role: 'firmware' | 'flashloader' = 'firmware';

      if (lower.includes('flashloader') || lower.includes('floader')) {
        role = 'flashloader';
        defaultOffset = '0x00082000';
      } else if (lower.includes('bootloader')) {
        defaultOffset = '0x1000';
      } else if (lower.includes('partition')) {
        defaultOffset = '0x8000';
      } else if (lower.includes('boot_app0')) {
        defaultOffset = '0xe000';
      } else if (lower.includes('merged') || files.length === 0) {
        defaultOffset = (platformHint === 'realtek-amebad' || device.family === 'realtek-amebad') ? '0x08000000' : '0x0';
      }

      const parsed = parseHexOffset(defaultOffset);
      added.push({
        id: `${Date.now()}-${i}-${file.name}`,
        fileName: file.name,
        sizeBytes: data.length,
        offsetHex: defaultOffset,
        offsetNum: parsed.value,
        data,
        role,
      });
      appendLog('info', `Loaded local file "${file.name}" (${formatBytes(data.length)}).`);
    }

    setFiles((prev) => [...prev, ...added]);
    e.target.value = '';
  };

  const updateFileOffset = (id: string, offsetHex: string) => {
    const parsed = parseHexOffset(offsetHex);
    setFiles((prev) =>
      prev.map((f) =>
        f.id === id ? { ...f, offsetHex, offsetNum: parsed.value } : f
      )
    );
  };

  const updateFileRole = (id: string, role: 'firmware' | 'flashloader') => {
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, role } : f)));
  };

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const executeFullErase = async () => {
    setConfirmModal(null);
    if (!driverRef.current || !device.compatible) return;
    setBusyOp('erasing');
    setEraseProgress({ active: true, percent: 5, status: 'Starting full flash erase...' });
    try {
      await driverRef.current.eraseAll((percent, status) => {
        setEraseProgress({ active: percent < 100, percent, status });
      }, files, amebaEraseSizeBytes);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      appendLog('error', `Full erase failed: ${msg}`);
      setEraseProgress({ active: false, percent: 0, status: 'Erase failed' });
    } finally {
      setBusyOp('idle');
    }
  };

  const executeFlash = async () => {
    setConfirmModal(null);
    if (!driverRef.current || !device.compatible || !validation.valid) return;
    setBusyOp('flashing');
    setFlashGameChoice((prev) => (prev === 'playing' ? 'playing' : 'prompt'));

    if (eraseBeforeFlash) {
      setEraseProgress({ active: true, percent: 15, status: 'Erasing flash before write...' });
    }

    setFlashProgress({
      active: true,
      percent: 0,
      currentFile: files[0]?.fileName || '—',
      fileIndex: 0,
      totalFiles: files.length,
      writtenBytes: 0,
      totalBytes: files[0]?.sizeBytes || 0,
      status: 'Initializing flash write...',
    });
    setVerifyProgress({
      active: false,
      percent: 0,
      status: 'Waiting for flash write...',
    });

    try {
      await driverRef.current.flashFiles(
        files,
        eraseBeforeFlash,
        (fileIndex, written, total) => {
          if (eraseBeforeFlash) {
            setEraseProgress({ active: false, percent: 100, status: 'Pre-flash erase complete' });
          }
          const pct = total > 0 ? Math.min(100, Math.round((written / total) * 100)) : 0;
          const fileEntry = files[fileIndex];
          setFlashProgress({
            active: true,
            percent: pct,
            currentFile: fileEntry ? fileEntry.fileName : `Image ${fileIndex + 1}`,
            fileIndex,
            totalFiles: files.length,
            writtenBytes: written,
            totalBytes: total,
            status: `Writing ${fileEntry ? fileEntry.fileName : 'firmware'} (${pct}%)`,
          });
          if (fileIndex === files.length - 1 && total > 0 && written >= total) {
            setVerifyProgress({
              active: true,
              percent: 50,
              status: 'Verifying MD5 checksum on chip — do not unplug...',
            });
          }
        },
        amebaEraseSizeBytes
      );

      setFlashProgress((prev) => ({
        ...prev,
        active: false,
        percent: 100,
        status: 'Flash write complete',
      }));
      setVerifyProgress({
        active: false,
        percent: 100,
        status: 'MD5 verified — safe to unplug',
      });
      setFlashCompleteModal(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      appendLog('error', `Flash failed: ${msg}`);
      setFlashProgress((prev) => ({
        ...prev,
        active: false,
        status: 'Flash failed — see terminal',
      }));
      setVerifyProgress({
        active: false,
        percent: 0,
        status: 'Verification failed — see terminal',
      });
    } finally {
      setBusyOp('idle');
    }
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  };

  const stageKey = (st: ExtractedStage) => `${st.hexOffset}-${st.name}`;

  const openExtractResults = (report: {
    mode: 'full' | 'smart' | 'range';
    filename: string;
    bytes: Uint8Array;
    stages: ExtractedStage[];
  }) => {
    const initialSel: Record<string, boolean> = {};
    for (const st of report.stages) {
      initialSel[stageKey(st)] = true;
    }
    setSelectedStageKeys(initialSel);
    setExtractReport(report);
    setExtractModalOpen(true);
  };

  const readAppPartitionSmart = async (
    driver: DriverManager,
    startAddr: number,
    avail: number,
    onPartProgress: (read: number, estTotal: number) => void
  ): Promise<Uint8Array | null> => {
    const probeLen = Math.min(0x1000, avail);
    const firstPage = await driver.readFlash(startAddr, probeLen);
    if (lastNonFFIndex(firstPage, 0, firstPage.length) < 0) {
      return null;
    }

    if (firstPage[0] !== 0xe9) {
      const rest =
        avail > probeLen
          ? await driver.readFlash(startAddr + probeLen, avail - probeLen, (r, t) =>
              onPartProgress(probeLen + r, probeLen + t)
            )
          : new Uint8Array(0);
      const combined = new Uint8Array(probeLen + rest.length);
      combined.set(firstPage, 0);
      combined.set(rest, probeLen);
      const last = lastNonFFIndex(combined, 0, combined.length);
      if (last < 0) return null;
      const trimmedLen = Math.min(combined.length, (last + 1 + 0xfff) & ~0xfff);
      return combined.slice(0, trimmedLen);
    }

    let current = firstPage;
    while (true) {
      const parsed = parseEspImageAt(current, 0);
      if (parsed && !parsed.incomplete) {
        return current.slice(0, parsed.length);
      }
      const targetTotal =
        parsed && parsed.needAtLeast && parsed.needAtLeast <= avail
          ? parsed.needAtLeast
          : avail;
      if (current.length >= targetTotal) {
        return current;
      }
      const remaining = targetTotal - current.length;
      const nextChunk = await driver.readFlash(
        startAddr + current.length,
        remaining,
        (r) => onPartProgress(current.length + r, targetTotal)
      );
      const merged = new Uint8Array(current.length + nextChunk.length);
      merged.set(current, 0);
      merged.set(nextChunk, current.length);
      current = merged;
    }
  };

  const executeExtract = async () => {
    if (!driverRef.current || !device.compatible || busyOp !== 'idle') return;

    const totalChipBytes = device.flashSizeBytes || 0x400000;
    let startAddr = 0;
    let readLen = totalChipBytes;

    if (extractMode === 'range') {
      const startParsed = parseHexOffset(extractStartHex);
      const sizeParsed = parseHexOffset(extractSizeHex);
      if (!startParsed.valid || startParsed.value === null) {
        appendLog('error', `Invalid extraction start address: ${extractStartHex}`);
        return;
      }
      if (!sizeParsed.valid || !sizeParsed.value || sizeParsed.value <= 0) {
        appendLog('error', `Invalid extraction length: ${extractSizeHex}`);
        return;
      }
      startAddr = startParsed.value;
      readLen = sizeParsed.value;
    }

    setBusyOp('reading');
    setExtractReport(null);
    setExtractModalOpen(false);
    setExtractGameChoice((prev) => (prev === 'playing' ? 'playing' : 'prompt'));
    setExtractProgress({
      active: true,
      percent: 0,
      readBytes: 0,
      totalBytes: extractMode === 'smart' ? 0x10000 : readLen,
      status: extractMode === 'smart' ? 'Reading bootloader & partition table...' : 'Reading flash memory...',
    });

    const safeChip = device.chipModel.replace(/[^a-zA-Z0-9_-]/g, '_');

    try {
      if (extractMode === 'smart') {
        const head = await driverRef.current.readFlash(0x0, 0x10000, (r, tot) => {
          const pct = tot > 0 ? Math.min(100, Math.round((r / tot) * 15)) : 5;
          setExtractProgress({
            active: true,
            percent: pct,
            readBytes: r,
            totalBytes: tot,
            status: 'Scanning partition table (64 KB)...',
          });
        });

        const ptOffset = findPartitionTableOffset(head);
        const ptParsed = ptOffset >= 0 ? parsePartitionTableAt(head, ptOffset) : { parts: [], rawLen: 0 };

        const isS3Family = /ESP32-(?:S2|S3|C2|C3|C6|H2|P4)/i.test(device.chipModel);
        const bootCands = isS3Family ? [0x0, 0x1000] : [0x1000, 0x0];
        let bootOffset = -1;
        let bootParsed: ReturnType<typeof parseEspImageAt> = null;
        for (const c of bootCands) {
          const info = parseEspImageAt(head, c);
          if (info && !info.incomplete && !info.isAppDesc) {
            bootOffset = c;
            bootParsed = info;
            break;
          }
        }

        if (ptOffset < 0 && bootOffset < 0) {
          appendLog('warn', 'No ESP32 partition table found — falling back to Full Flash Extract.');
          const fullDump = await driverRef.current.readFlash(0, totalChipBytes, (r, tot) => {
            const pct = tot > 0 ? Math.min(100, Math.round((r / tot) * 100)) : 0;
            setExtractProgress({
              active: true,
              percent: pct,
              readBytes: r,
              totalBytes: tot,
              status: `Extracting full flash (${pct}%)`,
            });
          });
          const filename = `${safeChip}_0x0_${formatBytes(fullDump.length).replace(/\s+/g, '')}.bin`;
          openExtractResults({ mode: 'full', filename, bytes: fullDump, stages: [] });
          setExtractProgress({
            active: false,
            percent: 100,
            readBytes: fullDump.length,
            totalBytes: fullDump.length,
            status: `Ready: ${filename}`,
          });
          return;
        }

        const stages: ExtractedStage[] = [];
        if (bootParsed && !bootParsed.incomplete && bootOffset >= 0) {
          const bBytes = head.slice(bootOffset, bootOffset + bootParsed.length);
          stages.push({
            name: 'bootloader',
            typeLabel: 'bootloader',
            offset: bootOffset,
            hexOffset: `0x${bootOffset.toString(16)}`,
            bytes: bBytes,
            filename: `${safeChip}_0x${bootOffset.toString(16)}_bootloader.bin`,
          });
          appendLog('info', `Detected bootloader @ 0x${bootOffset.toString(16)} (${formatBytes(bBytes.length)})`);
        }

        if (ptOffset >= 0) {
          const ptLen = Math.min(head.length - ptOffset, Math.max(0xc00, ptParsed.rawLen));
          const ptBytes = head.slice(ptOffset, ptOffset + ptLen);
          stages.push({
            name: 'partitions',
            typeLabel: 'partition-table',
            offset: ptOffset,
            hexOffset: `0x${ptOffset.toString(16)}`,
            bytes: ptBytes,
            filename: `${safeChip}_0x${ptOffset.toString(16)}_partitions.bin`,
          });
          appendLog('info', `Detected partition table @ 0x${ptOffset.toString(16)} (${ptParsed.parts.length} entries)`);
        }

        const partsToRead = ptParsed.parts.filter(
          (p) => p.offset < totalChipBytes && (p.type === 0x00 || p.subtype === 0x00 || extractIncludeFs)
        );

        for (let i = 0; i < partsToRead.length; i++) {
          const p = partsToRead[i];
          const avail = Math.min(p.size, totalChipBytes - p.offset);
          if (avail <= 0) continue;

          if (p.offset + avail <= head.length) {
            const lastIdx = lastNonFFIndex(head, p.offset, avail);
            if (lastIdx >= 0) {
              const len = p.subtype === 0x00 ? Math.min(avail, 0x2000) : avail;
              stages.push({
                name: p.name,
                typeLabel: p.typeLabel,
                offset: p.offset,
                hexOffset: p.hexOffset,
                bytes: head.slice(p.offset, p.offset + len),
                filename: `${safeChip}_${p.hexOffset}_${p.name}.bin`,
              });
            }
            continue;
          }

          if (p.type === 0x00) {
            const appBytes = await readAppPartitionSmart(
              driverRef.current,
              p.offset,
              avail,
              (r, tot) => {
                const basePct = 15 + Math.round(((i + r / Math.max(1, tot)) / Math.max(1, partsToRead.length)) * 85);
                setExtractProgress({
                  active: true,
                  percent: Math.min(99, basePct),
                  readBytes: r,
                  totalBytes: tot,
                  status: `Extracting ${p.name} (${p.hexOffset})...`,
                });
              }
            );
            if (appBytes && appBytes.length > 0) {
              stages.push({
                name: p.name,
                typeLabel: p.typeLabel,
                offset: p.offset,
                hexOffset: p.hexOffset,
                bytes: appBytes,
                filename: `${safeChip}_${p.hexOffset}_${p.name}.bin`,
              });
            }
          } else if (extractIncludeFs) {
            const fsData = await driverRef.current.readFlash(p.offset, avail, (r, tot) => {
              const basePct = 15 + Math.round(((i + r / Math.max(1, tot)) / Math.max(1, partsToRead.length)) * 85);
              setExtractProgress({
                active: true,
                percent: Math.min(99, basePct),
                readBytes: r,
                totalBytes: tot,
                status: `Extracting ${p.name} (${p.hexOffset})...`,
              });
            });
            const last = lastNonFFIndex(fsData, 0, fsData.length);
            if (last >= 0) {
              const len = Math.min(fsData.length, (last + 1 + 0xfff) & ~0xfff);
              stages.push({
                name: p.name,
                typeLabel: p.typeLabel,
                offset: p.offset,
                hexOffset: p.hexOffset,
                bytes: fsData.slice(0, len),
                filename: `${safeChip}_${p.hexOffset}_${p.name}.bin`,
              });
            }
          }
        }

        const sortedStages = stages.sort((a, b) => a.offset - b.offset);
        const merged = buildMergedFirmwareBuffer(sortedStages);
        const filename = `${safeChip}_smart_merged_${formatBytes(merged.length).replace(/\s+/g, '')}.bin`;
        openExtractResults({ mode: 'smart', filename, bytes: merged, stages: sortedStages });
        setExtractProgress({
          active: false,
          percent: 100,
          readBytes: merged.length,
          totalBytes: merged.length,
          status: `Ready: ${filename} (${sortedStages.length} partitions)`,
        });
        return;
      }

      // Full Flash Extract or Custom Range
      const data = await driverRef.current.readFlash(startAddr, readLen, (readBytes, totalBytes) => {
        const pct = totalBytes > 0 ? Math.min(100, Math.round((readBytes / totalBytes) * 100)) : 0;
        setExtractProgress({
          active: true,
          percent: pct,
          readBytes,
          totalBytes,
          status: `Extracting flash (${pct}%)`,
        });
      });

      const stages =
        extractMode === 'full'
          ? parseExtractedStagesFromBuffer(data, data.length, safeChip, true)
          : [];
      const filename = `${safeChip}_0x${startAddr.toString(16)}_${formatBytes(data.length).replace(/\s+/g, '')}.bin`;
      openExtractResults({ mode: extractMode, filename, bytes: data, stages });

      setExtractProgress({
        active: false,
        percent: 100,
        readBytes: data.length,
        totalBytes: data.length,
        status:
          stages.length > 0
            ? `Ready: ${filename} (${stages.length} partitions detected)`
            : `Ready: ${filename}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      appendLog('error', `Firmware extraction failed: ${msg}`);
      setExtractProgress((prev) => ({
        ...prev,
        active: false,
        status: 'Extraction failed — see terminal',
      }));
    } finally {
      setBusyOp('idle');
    }
  };

  const handleReset = async () => {
    if (!driverRef.current || busyOp !== 'idle') return;
    setBusyOp('resetting');
    try {
      await driverRef.current.resetDevice();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      appendLog('warn', msg);
    } finally {
      setBusyOp('idle');
    }
  };

  const copyTerminal = async () => {
    const text = terminalLogs
      .map((l) => `[${l.timestamp}] [${l.level.toUpperCase()}] ${l.message}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      appendLog('info', 'Terminal output copied to clipboard.');
    } catch {
      appendLog('warn', 'Clipboard write failed.');
    }
  };

  const isBusy = busyOp !== 'idle';

  return (
    <section className="section" style={{ borderBottom: 'none' }}>
      <div className="container">
        <div className="section-header">
          <HeroLogo size={140} />
          <h1 className="section-title">Web Flasher</h1>
          <p className="section-subtitle">
            Connect supported microcontrollers over USB-Serial to identify hardware, extract
            existing flash, erase flash, and write firmware images directly from your browser.
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
          {!hasWebSerial && (
            <>
              <div className="alert alert-danger">
                <AlertTriangle size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <strong>Web Serial API Unavailable:</strong>{' '}
                  {!isSecure
                    ? 'Web Serial requires a secure HTTPS context.'
                    : 'Your current browser does not expose the Web Serial or WebUSB API. Please use Google Chrome or Microsoft Edge on desktop, or Chrome on Android with a USB-OTG adapter.'}
                </div>
              </div>

              {noSerialGameChoice === 'prompt' && (
                <div className="card" style={{ borderColor: 'rgba(167, 139, 250, 0.45)' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '1rem',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <Gamepad2 size={20} color="#c4b5fd" />
                      <strong style={{ color: 'var(--text-primary)' }}>
                        Want to play GH0ST3CH&apos;s Bordem Game?
                      </strong>
                    </div>
                    <div className="cta-row" style={{ margin: 0 }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => setNoSerialGameChoice('playing')}
                      >
                        Yes, Play
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setNoSerialGameChoice('dismissed')}
                      >
                        No Thanks
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {noSerialGameChoice === 'playing' && (
                <GhostBordemGame onClose={() => setNoSerialGameChoice('dismissed')} />
              )}
            </>
          )}

          <div className="alert alert-info">
            <ShieldAlert size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <strong>Local-Only Processing &amp; Hardware Disclaimer:</strong> Firmware files stay
              strictly in your browser&apos;s memory and are never uploaded to any server. Flashing
              incompatible images or incorrect memory offsets can render a device unbootable. Always
              verify target chip model and offsets before writing.
            </div>
          </div>
        </div>

        <div className="flasher-layout">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* 1. Connection & Hardware Detection */}
            <div className="card">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '1rem',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                }}
              >
                <h2 style={{ margin: 0, fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Cpu size={18} color="#fb923c" />
                  1. Device Connection
                </h2>
                <span
                  className={`badge ${
                    device.connected
                      ? device.compatible
                        ? 'badge-green'
                        : 'badge-red'
                      : 'badge-amber'
                  }`}
                >
                  {device.connected
                    ? device.compatible
                      ? 'Connected & Supported'
                      : 'Unsupported / No Sync'
                    : 'Disconnected'}
                </span>
              </div>

              <div className="form-grid" style={{ marginBottom: '1rem' }}>
                <div className="field">
                  <label htmlFor="target-family">Target Platform</label>
                  <select
                    id="target-family"
                    className="select"
                    value={platformHint}
                    disabled={device.connected || isBusy}
                    onChange={(e) => setPlatformHint(e.target.value as TargetPlatformHint)}
                  >
                    <option value="espressif">Espressif (ESP32 / S2 / S3 / C2 / C3 / C5 / C6 / H2 / P4)</option>
                    <option value="realtek-amebad">Realtek AmebaD (BW16 / RTL8720DN)</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="baud-rate">Serial Baud Rate</label>
                  <select
                    id="baud-rate"
                    className="select input-mono"
                    value={selectedBaud}
                    disabled={isBusy}
                    onChange={(e) => handleBaudChange(Number(e.target.value))}
                  >
                    {BAUD_RATES.map((rate) => (
                      <option key={rate} value={rate}>
                        {rate} bps {rate === 115200 ? '(Default)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="cta-row" style={{ marginBottom: '1rem' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!hasWebSerial || device.connected || isBusy}
                  onClick={handleConnect}
                >
                  <Plug size={16} />
                  {busyOp === 'connecting' ? 'Connecting...' : 'Connect Device'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!device.connected || busyOp === 'erasing' || busyOp === 'flashing' || busyOp === 'reading'}
                  onClick={handleDisconnect}
                >
                  <PowerOff size={16} />
                  Disconnect Device
                </button>
                {platformHint === 'realtek-amebad' && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={!hasWebSerial || isBusy}
                    onClick={handleReadAmebaMac}
                    title="Reads Wi-Fi / BLE MAC from normal-boot logs or AT firmware at 115200 bps (without BURN mode)"
                  >
                    <Cpu size={16} />
                    {busyOp === 'reading' ? 'Reading MAC...' : 'Read MAC (Normal Boot)'}
                  </button>
                )}
              </div>

              {platformHint === 'realtek-amebad' && (
                <p
                  style={{
                    fontSize: '0.82rem',
                    color: 'var(--text-muted)',
                    marginTop: '-0.35rem',
                    marginBottom: '1rem',
                    lineHeight: 1.45,
                  }}
                >
                  <strong>How Read MAC works:</strong> Click <strong>Read MAC (Normal Boot)</strong> while your BW16 is
                  booted normally (not holding BURN). It opens the serial port at 115200 bps, pulses RTS (or tap{' '}
                  <strong>RST</strong> when prompted), and listens for boot logs or <code>ATW?</code> /{' '}
                  <code>AT+WGETMAC?</code> responses to extract your Wi-Fi and BLE MAC addresses.
                </p>
              )}

              <div className="info-grid">
                <div className="info-item">
                  <div className="info-label">Detected Chip</div>
                  <div className="info-value">{device.chipModel}</div>
                </div>
                <div className="info-item">
                  <div className="info-label">Chip Revision</div>
                  <div className="info-value">{device.chipRevision}</div>
                </div>
                {platformHint !== 'realtek-amebad' && (
                  <div className="info-item">
                    <div className="info-label">Flash Size</div>
                    <div className="info-value">{device.flashSizeLabel}</div>
                  </div>
                )}
                <div className="info-item">
                  <div className="info-label">MAC Address</div>
                  <div className="info-value">
                    {platformHint === 'realtek-amebad' && device.macAddress === '—'
                      ? 'Run "Read MAC (Normal Boot)"'
                      : device.macAddress}
                  </div>
                </div>
                {platformHint !== 'realtek-amebad' && (
                  <div className="info-item">
                    <div className="info-label">PSRAM</div>
                    <div className="info-value">{device.psramLabel}</div>
                  </div>
                )}
                <div className="info-item">
                  <div className="info-label">Bootloader Status</div>
                  <div className="info-value">{device.bootloaderStatus}</div>
                </div>
                <div className="info-item">
                  <div className="info-label">Current Baud Rate</div>
                  <div className="info-value">{device.currentBaudRate} bps</div>
                </div>
                <div className="info-item">
                  <div className="info-label">Serial Port</div>
                  <div className="info-value">{device.portLabel}</div>
                </div>
              </div>

              {device.requiresManualBootloaderNote && (
                <div className="alert alert-warning" style={{ marginTop: '0.85rem' }}>
                  <Info size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>{device.requiresManualBootloaderNote}</div>
                </div>
              )}
            </div>

            {/* 2. Firmware File Management */}
            <div className="card">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '1rem',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                }}
              >
                <h2 style={{ margin: 0, fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <HardDriveUpload size={18} color="#fb923c" />
                  2. Firmware Images &amp; Offsets
                </h2>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".bin,.img"
                    multiple
                    style={{ display: 'none' }}
                    onChange={handleFileSelect}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={isBusy}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <FolderPlus size={15} />
                    Add Firmware
                  </button>
                  {files.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={isBusy}
                      onClick={() => setFiles([])}
                    >
                      Clear All
                    </button>
                  )}
                </div>
              </div>

              {files.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  {platformHint === 'realtek-amebad' ? (
                    <>
                      No firmware files loaded. You can run <strong>Full Erase</strong> right away
                      without loading any files, or add <code>.bin</code> firmware images here to flash.
                    </>
                  ) : (
                    <>
                      No firmware files loaded. You can run <strong>Full Erase</strong> or{' '}
                      <strong>Extract Firmware</strong> without loading any files, or add{' '}
                      <code>.bin</code> images here to flash.
                    </>
                  )}
                </p>
              ) : (
                <div className="firmware-list">
                  {files.map((entry) => (
                    <div key={entry.id} className="firmware-row">
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '0.9rem', wordBreak: 'break-all' }}>
                          {entry.fileName}
                        </div>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          {formatBytes(entry.sizeBytes)}
                          {(platformHint === 'realtek-amebad' || device.family === 'realtek-amebad') && (
                            <>
                              {' · '}
                              <select
                                aria-label={`Role for ${entry.fileName}`}
                                value={entry.role || 'firmware'}
                                disabled={isBusy}
                                onChange={(e) =>
                                  updateFileRole(
                                    entry.id,
                                    e.target.value as 'firmware' | 'flashloader'
                                  )
                                }
                                style={{
                                  background: 'var(--bg-primary)',
                                  color: 'var(--text-primary)',
                                  border: '1px solid var(--border-subtle)',
                                  borderRadius: '4px',
                                  fontSize: '0.75rem',
                                }}
                              >
                                <option value="firmware">Flash Image</option>
                                <option value="flashloader">AmebaD Flashloader</option>
                              </select>
                            </>
                          )}
                        </div>
                      </div>

                      <div>
                        <input
                          type="text"
                          className="input input-mono"
                          aria-label={`Hex offset for ${entry.fileName}`}
                          value={entry.offsetHex}
                          disabled={isBusy || entry.role === 'flashloader'}
                          onChange={(e) => updateFileOffset(entry.id, e.target.value)}
                          placeholder="0x10000"
                        />
                      </div>

                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={isBusy}
                        aria-label={`Remove ${entry.fileName}`}
                        onClick={() => removeFile(entry.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {validation.errors.length > 0 && (
                <div className="alert alert-danger" style={{ marginTop: '0.85rem' }}>
                  <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                  <div>
                    {validation.errors.map((err) => (
                      <div key={err}>{err}</div>
                    ))}
                  </div>
                </div>
              )}

              {validation.warnings.length > 0 && (
                <div className="alert alert-warning" style={{ marginTop: '0.85rem' }}>
                  <Info size={18} style={{ flexShrink: 0 }} />
                  <div>
                    {validation.warnings.map((warn) => (
                      <div key={warn}>{warn}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 3. Flash, Erase & Reset Operations */}
            <div className="card">
              <h2 style={{ margin: '0 0 0.85rem', fontSize: '1.1rem' }}>
                3. Operations &amp; Progress
              </h2>

              {platformHint === 'realtek-amebad' && (
                <div className="field" style={{ maxWidth: '320px', marginBottom: '1rem' }}>
                  <label htmlFor="ameba-erase-size">BW16 Erase Flash Size</label>
                  <select
                    id="ameba-erase-size"
                    className="select input-mono"
                    value={amebaEraseSizeBytes}
                    disabled={isBusy}
                    onChange={(e) => setAmebaEraseSizeBytes(Number(e.target.value))}
                  >
                    <option value={0x200000}>2 MB (Default - Standard BW16)</option>
                    <option value={0x400000}>4 MB (BW16E / Extended)</option>
                    <option value={0x800000}>8 MB</option>
                    <option value={0x1000000}>16 MB</option>
                  </select>
                </div>
              )}

              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.6rem',
                  marginBottom: '1rem',
                  cursor: 'pointer',
                  fontSize: '0.9rem',
                }}
              >
                <input
                  type="checkbox"
                  checked={eraseBeforeFlash}
                  disabled={isBusy}
                  onChange={(e) => setEraseBeforeFlash(e.target.checked)}
                  style={{ marginTop: '0.25rem', accentColor: '#fb923c' }}
                />
                <span>
                  <strong>Erase Before Flash (Recommended)</strong>
                  <br />
                  <span style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                    Full erase destroys all existing firmware, NVS settings, Wi-Fi credentials, and
                    stored data on flash. Uncheck only if you need to preserve existing partitions.
                  </span>
                </span>
              </label>

              <div className="cta-row" style={{ justifyContent: 'flex-start', marginBottom: '1.25rem' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!device.compatible || !validation.valid || isBusy}
                  onClick={() =>
                    eraseBeforeFlash ? setConfirmModal('flash-erase') : executeFlash()
                  }
                >
                  <CheckCircle2 size={16} />
                  {busyOp === 'flashing' ? 'Flashing...' : 'Flash Firmware'}
                </button>

                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={!device.compatible || isBusy}
                  onClick={() => setConfirmModal('erase')}
                >
                  <Trash2 size={16} />
                  {busyOp === 'erasing' ? 'Erasing...' : 'Full Erase'}
                </button>

                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!device.compatible || isBusy}
                  onClick={handleReset}
                >
                  <RotateCcw size={16} />
                  Reset Device
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                <div className="progress-wrap">
                  <div className="progress-header">
                    <span>Erase Progress: {eraseProgress.status}</span>
                    <span>{eraseProgress.percent}%</span>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill amber"
                      style={{ width: `${eraseProgress.percent}%` }}
                    />
                  </div>
                </div>

                <div className="progress-wrap">
                  <div className="progress-header">
                    <span>
                      Flash Progress: {flashProgress.currentFile} ({flashProgress.writtenBytes}/
                      {flashProgress.totalBytes} B)
                    </span>
                    <span>{flashProgress.percent}%</span>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill green"
                      style={{ width: `${flashProgress.percent}%` }}
                    />
                  </div>
                </div>

                <div className="progress-wrap">
                  <div className="progress-header">
                    <span>MD5 Verification: {verifyProgress.status}</span>
                    <span>{verifyProgress.percent}%</span>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{ width: `${verifyProgress.percent}%` }}
                    />
                  </div>
                </div>
              </div>

              {hasWebSerial && (busyOp === 'flashing' || flashGameChoice === 'playing') && (
                <>
                  {flashGameChoice === 'prompt' && (
                    <div
                      style={{
                        marginTop: '1rem',
                        padding: '0.8rem 0.95rem',
                        borderRadius: '8px',
                        background: 'rgba(52, 25, 94, 0.35)',
                        border: '1px solid rgba(167, 139, 250, 0.35)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                        <Gamepad2 size={18} color="#c4b5fd" />
                        <span style={{ fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                          Play <strong>GH0ST3CH&apos;s Bordem Game</strong> while flashing?
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '0.45rem' }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => setFlashGameChoice('playing')}
                        >
                          Yes, Play
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setFlashGameChoice('dismissed')}
                        >
                          No Thanks
                        </button>
                      </div>
                    </div>
                  )}

                  {flashGameChoice === 'playing' && (
                    <GhostBordemGame onClose={() => setFlashGameChoice('dismissed')} />
                  )}
                </>
              )}
            </div>

            {/* 4. Extract Flash from Chip (Espressif only) */}
            {platformHint === 'espressif' && (
            <div className="card">
              <h2 style={{ margin: '0 0 0.75rem', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Download size={18} color="#fb923c" />
                4. Extract Flash from Chip
              </h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', marginBottom: '1rem', lineHeight: 1.5 }}>
                <strong>Full Flash Extract</strong> backs up the entire chip—including all saved Wi-Fi
                settings, presets, and stored files—and splits out every detected partition.{' '}
                <strong>Smart Flash Extract</strong> extracts just the main program and boot setup so
                it stays clean like stock firmware, unless you check the box below to also include
                saved settings and files. <strong>Custom Range</strong> reads a specific hex address
                and length.
              </p>

              <div className="cta-row" style={{ justifyContent: 'flex-start', marginBottom: '0.9rem' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${extractMode === 'full' ? 'btn-primary' : 'btn-secondary'}`}
                  disabled={isBusy}
                  onClick={() => setExtractMode('full')}
                >
                  Full Flash Extract
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${extractMode === 'smart' ? 'btn-primary' : 'btn-secondary'}`}
                  disabled={isBusy}
                  onClick={() => setExtractMode('smart')}
                >
                  Smart Flash Extract
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${extractMode === 'range' ? 'btn-primary' : 'btn-secondary'}`}
                  disabled={isBusy}
                  onClick={() => setExtractMode('range')}
                >
                  Custom Range
                </button>
              </div>

              {extractMode === 'smart' && (
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.5rem',
                    marginBottom: '0.75rem',
                    fontSize: '0.85rem',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={extractIncludeFs}
                    disabled={isBusy}
                    onChange={(e) => setExtractIncludeFs(e.target.checked)}
                    style={{ accentColor: '#fb923c', marginTop: '0.2rem' }}
                  />
                  <span>
                    Include SPIFFS / LittleFS / NVS data partitions (saved Wi-Fi settings, presets, and stored files)
                  </span>
                </label>
              )}

              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 0, marginBottom: '0.9rem' }}>
                Reading at <strong>{device.connected ? device.currentBaudRate : selectedBaud} bps</strong>.
                {(device.connected ? device.currentBaudRate : selectedBaud) <= 115200 && (
                  <> Select <strong>460800</strong> or <strong>921600 bps</strong> in Section 1 for much faster extraction.</>
                )}
              </p>

              {extractMode === 'range' && (
                <div className="form-grid" style={{ marginBottom: '1rem' }}>
                  <div className="field">
                    <label htmlFor="extract-start">Start Address (Hex)</label>
                    <input
                      id="extract-start"
                      type="text"
                      className="input input-mono"
                      value={extractStartHex}
                      disabled={isBusy}
                      onChange={(e) => setExtractStartHex(e.target.value)}
                      placeholder="0x0"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="extract-size">Length (Hex Bytes)</label>
                    <input
                      id="extract-size"
                      type="text"
                      className="input input-mono"
                      value={extractSizeHex}
                      disabled={isBusy}
                      onChange={(e) => setExtractSizeHex(e.target.value)}
                      placeholder="0x400000"
                    />
                  </div>
                </div>
              )}

              <div className="cta-row" style={{ justifyContent: 'flex-start', marginBottom: '1rem' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!device.compatible || device.family !== 'espressif' || isBusy}
                  onClick={executeExtract}
                >
                  <Download size={16} />
                  {busyOp === 'reading'
                    ? 'Extracting...'
                    : extractMode === 'smart'
                      ? 'Smart Flash Extract'
                      : extractMode === 'full'
                        ? `Extract Full Flash (${device.flashSizeLabel || '4MB'})`
                        : 'Extract Custom Range'}
                </button>
                {extractMode === 'range' && device.flashSizeBytes && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={isBusy}
                    onClick={() => {
                      setExtractStartHex('0x0');
                      setExtractSizeHex(`0x${device.flashSizeBytes!.toString(16)}`);
                    }}
                  >
                    Use Full Flash ({device.flashSizeLabel})
                  </button>
                )}
              </div>

              <div className="progress-wrap">
                <div className="progress-header">
                  <span>
                    Extract Progress: {extractProgress.status} ({extractProgress.readBytes}/
                    {extractProgress.totalBytes} B)
                  </span>
                  <span>{extractProgress.percent}%</span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${extractProgress.percent}%` }}
                  />
                </div>
              </div>

              {extractReport && (
                <div
                  style={{
                    marginTop: '1rem',
                    padding: '0.85rem',
                    borderRadius: '8px',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.5rem',
                      flexWrap: 'wrap',
                      marginBottom: extractReport.stages.length > 0 ? '0.75rem' : 0,
                    }}
                  >
                    <strong style={{ fontSize: '0.88rem' }}>
                      Extracted: {extractReport.filename} ({formatBytes(extractReport.bytes.length)})
                    </strong>
                    <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => setExtractModalOpen(true)}
                      >
                        <Download size={14} />
                        Download Options
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setFiles([
                            {
                              id: `extracted-${Date.now()}`,
                              fileName: extractReport.filename,
                              sizeBytes: extractReport.bytes.length,
                              offsetHex: extractMode === 'range' ? extractStartHex : '0x0',
                              offsetNum:
                                extractMode === 'range'
                                  ? (parseHexOffset(extractStartHex).value ?? 0)
                                  : 0,
                              data: extractReport.bytes,
                              role: 'firmware',
                            },
                          ]);
                          appendLog(
                            'success',
                            `Loaded ${extractReport.filename} into Section 2 (Firmware Files) for flashing.`
                          );
                        }}
                      >
                        Load into Flasher ↑
                      </button>
                      {extractReport.stages.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            const manifest = extractReport.stages
                              .map(
                                (s) =>
                                  `${s.hexOffset.padEnd(10)} ${s.filename} (${s.typeLabel}, ${s.bytes.length} bytes)`
                              )
                              .join('\n');
                            const zipBlob = buildStoreZipBlob([
                              ...extractReport.stages.map((s) => ({
                                name: s.filename,
                                data: s.bytes,
                              })),
                              { name: 'flash_offsets.txt', data: manifest + '\n' },
                            ]);
                            triggerDownload(
                              zipBlob,
                              extractReport.filename.replace(/\.bin$/i, '_partitions.zip')
                            );
                          }}
                        >
                          Download All Partitions (.zip)
                        </button>
                      )}
                    </div>
                  </div>

                  {extractReport.stages.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                      {extractReport.stages.map((st) => (
                        <div
                          key={`${st.hexOffset}-${st.name}`}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '0.5rem',
                            padding: '0.45rem 0.6rem',
                            borderRadius: '6px',
                            background: 'var(--bg-primary)',
                            fontSize: '0.8rem',
                          }}
                        >
                          <div className="input-mono">
                            <strong>{st.name}</strong> ({st.typeLabel}) @ {st.hexOffset} ·{' '}
                            {formatBytes(st.bytes.length)}
                          </div>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() =>
                              triggerDownload(
                                new Blob([st.bytes.slice().buffer], {
                                  type: 'application/octet-stream',
                                }),
                                st.filename
                              )
                            }
                          >
                            Download .bin
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {hasWebSerial && (busyOp === 'reading' || extractGameChoice === 'playing') && (
                <>
                  {extractGameChoice === 'prompt' && (
                    <div
                      style={{
                        marginTop: '1rem',
                        padding: '0.8rem 0.95rem',
                        borderRadius: '8px',
                        background: 'rgba(52, 25, 94, 0.35)',
                        border: '1px solid rgba(167, 139, 250, 0.35)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                        <Gamepad2 size={18} color="#c4b5fd" />
                        <span style={{ fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                          Play <strong>GH0ST3CH&apos;s Bordem Game</strong> while extracting?
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '0.45rem' }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => setExtractGameChoice('playing')}
                        >
                          Yes, Play
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setExtractGameChoice('dismissed')}
                        >
                          No Thanks
                        </button>
                      </div>
                    </div>
                  )}

                  {extractGameChoice === 'playing' && (
                    <GhostBordemGame onClose={() => setExtractGameChoice('dismissed')} />
                  )}
                </>
              )}
            </div>
            )}
          </div>

          {/* Right Column: Live Serial Terminal */}
          <div className="terminal-panel">
            <div className="terminal-toolbar">
              <div className="terminal-title">
                <TerminalIcon size={15} color="#fb923c" />
                <span>LIVE BOOTLOADER &amp; FLASHER OUTPUT</span>
              </div>
              <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    fontSize: '0.78rem',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={autoScroll}
                    onChange={(e) => setAutoScroll(e.target.checked)}
                    style={{ accentColor: '#fb923c' }}
                  />
                  Auto-scroll
                </label>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={copyTerminal}
                >
                  <ClipboardCopy size={13} />
                  Copy
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setTerminalLogs([])}
                >
                  Clear Terminal
                </button>
              </div>
            </div>

            <div className="terminal-body" ref={terminalBodyRef}>
              {terminalLogs.length === 0 ? (
                <div style={{ color: 'var(--text-muted)' }}>Terminal cleared.</div>
              ) : (
                terminalLogs.map((entry) => (
                  <div key={entry.id} className="term-line">
                    <span className="term-time">[{entry.timestamp}]</span>
                    <span className={`term-${entry.level}`}>{entry.message}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {confirmModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#fca5a5' }}>
              <AlertTriangle size={20} />
              Confirm Destructive Flash Operation
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
              {confirmModal === 'erase'
                ? 'Full Erase will permanently destroy all existing firmware, NVS settings, stored Wi-Fi credentials, and user data on the connected microcontroller.'
                : 'Erase Before Flash is enabled. This will erase the entire flash chip—destroying all existing firmware, settings, and stored credentials—before writing your selected images.'}
            </p>
            <div className="cta-row" style={{ justifyContent: 'flex-end', marginTop: '1.25rem' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmModal(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={confirmModal === 'erase' ? executeFullErase : executeFlash}
              >
                Confirm &amp; Proceed
              </button>
            </div>
          </div>
        </div>
      )}

      {flashCompleteModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#4ade80' }}>
              <CheckCircle2 size={20} />
              Firmware Flash Complete — MD5 Verified
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
              All firmware images were written and MD5-verified on the chip. It is now safe to reset or unplug your device.
            </p>
            <div className="cta-row" style={{ justifyContent: 'flex-end', marginTop: '1.25rem' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setFlashCompleteModal(false)}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {extractModalOpen && extractReport && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card" style={{ maxWidth: '640px', width: '92vw', maxHeight: '85vh', overflowY: 'auto' }}>
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#4ade80' }}>
              <CheckCircle2 size={20} />
              Flash Extraction Complete
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '0.9rem' }}>
              Extracted <strong>{extractReport.filename}</strong> ({formatBytes(extractReport.bytes.length)})
              {extractReport.stages.length > 0
                ? ` with ${extractReport.stages.length} detected partitions.`
                : '.'}
            </p>

            <div className="cta-row" style={{ justifyContent: 'flex-start', marginBottom: '1rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() =>
                  triggerDownload(
                    new Blob([extractReport.bytes.slice().buffer], { type: 'application/octet-stream' }),
                    extractReport.filename
                  )
                }
              >
                <Download size={16} />
                {extractReport.mode === 'smart'
                  ? 'Download Merged .bin'
                  : extractReport.mode === 'full'
                    ? 'Download Full Extract .bin'
                    : 'Download Range .bin'}
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setFiles([
                    {
                      id: `extracted-${Date.now()}`,
                      fileName: extractReport.filename,
                      sizeBytes: extractReport.bytes.length,
                      offsetHex: extractMode === 'range' ? extractStartHex : '0x0',
                      offsetNum:
                        extractMode === 'range'
                          ? (parseHexOffset(extractStartHex).value ?? 0)
                          : 0,
                      data: extractReport.bytes,
                      role: 'firmware',
                    },
                  ]);
                  appendLog(
                    'success',
                    `Loaded ${extractReport.filename} into Section 2 (Firmware Files) for flashing.`
                  );
                  setExtractModalOpen(false);
                }}
              >
                Load into Flasher ↑
              </button>
            </div>

            {extractReport.stages.length > 0 && (
              <div
                style={{
                  borderTop: '1px solid var(--border-subtle)',
                  paddingTop: '0.9rem',
                  marginTop: '0.5rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.5rem',
                    flexWrap: 'wrap',
                    marginBottom: '0.65rem',
                  }}
                >
                  <strong style={{ fontSize: '0.88rem' }}>
                    Detected Partitions ({Object.values(selectedStageKeys).filter(Boolean).length}/
                    {extractReport.stages.length} selected)
                  </strong>
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        const all: Record<string, boolean> = {};
                        extractReport.stages.forEach((s) => {
                          all[stageKey(s)] = true;
                        });
                        setSelectedStageKeys(all);
                      }}
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setSelectedStageKeys({})}
                    >
                      Select None
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginBottom: '0.9rem' }}>
                  {extractReport.stages.map((st) => {
                    const key = stageKey(st);
                    const checked = Boolean(selectedStageKeys[key]);
                    return (
                      <div
                        key={key}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '0.5rem',
                          padding: '0.45rem 0.65rem',
                          borderRadius: '6px',
                          background: 'var(--bg-primary)',
                          fontSize: '0.8rem',
                        }}
                      >
                        <label
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            cursor: 'pointer',
                            flex: 1,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedStageKeys((prev) => ({
                                ...prev,
                                [key]: e.target.checked,
                              }))
                            }
                            style={{ accentColor: '#fb923c' }}
                          />
                          <span className="input-mono">
                            <strong>{st.name}</strong> ({st.typeLabel}) @ {st.hexOffset} ·{' '}
                            {formatBytes(st.bytes.length)}
                          </span>
                        </label>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            triggerDownload(
                              new Blob([st.bytes.slice().buffer], {
                                type: 'application/octet-stream',
                              }),
                              st.filename
                            )
                          }
                        >
                          Download .bin
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="cta-row" style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={extractReport.stages.filter((s) => selectedStageKeys[stageKey(s)]).length === 0}
                    onClick={() => {
                      const chosen = extractReport.stages.filter((s) => selectedStageKeys[stageKey(s)]);
                      if (chosen.length === 0) return;
                      const manifest = chosen
                        .map(
                          (s) =>
                            `${s.hexOffset.padEnd(10)} ${s.filename} (${s.typeLabel}, ${s.bytes.length} bytes)`
                        )
                        .join('\n');
                      const zipBlob = buildStoreZipBlob([
                        ...chosen.map((s) => ({ name: s.filename, data: s.bytes })),
                        { name: 'flash_offsets.txt', data: manifest + '\n' },
                      ]);
                      triggerDownload(
                        zipBlob,
                        extractReport.filename.replace(/\.bin$/i, '_selected_partitions.zip')
                      );
                    }}
                  >
                    Download Selected (.zip)
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={extractReport.stages.filter((s) => selectedStageKeys[stageKey(s)]).length === 0}
                    onClick={() => {
                      const chosen = extractReport.stages.filter((s) => selectedStageKeys[stageKey(s)]);
                      chosen.forEach((s, idx) => {
                        setTimeout(() => {
                          triggerDownload(
                            new Blob([s.bytes.slice().buffer], {
                              type: 'application/octet-stream',
                            }),
                            s.filename
                          );
                        }, idx * 180);
                      });
                    }}
                  >
                    Download Selected Separately
                  </button>
                </div>
              </div>
            )}

            <div className="cta-row" style={{ justifyContent: 'flex-end', marginTop: '1.25rem' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setExtractModalOpen(false)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
