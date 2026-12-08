export type ChipFamily = 'espressif' | 'realtek-amebad' | 'unsupported';

export type LogLevel = 'info' | 'success' | 'warn' | 'error';

export interface TerminalEntry {
  id: string;
  timestamp: string;
  level: LogLevel;
  message: string;
}

export interface DeviceInfo {
  connected: boolean;
  family: ChipFamily;
  chipModel: string;
  chipRevision: string;
  macAddress: string;
  psramLabel: string;
  flashSizeBytes: number | null;
  flashSizeLabel: string;
  bootloaderStatus: string;
  currentBaudRate: number;
  compatible: boolean;
  compatibilityReason: string;
  portLabel: string;
  requiresManualBootloaderNote?: string;
}

export interface FirmwareFileEntry {
  id: string;
  fileName: string;
  sizeBytes: number;
  offsetHex: string;
  offsetNum: number | null;
  data: Uint8Array;
  role?: 'firmware' | 'flashloader';
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface EraseProgress {
  active: boolean;
  percent: number;
  status: string;
}

export interface FlashProgress {
  active: boolean;
  percent: number;
  currentFile: string;
  fileIndex: number;
  totalFiles: number;
  writtenBytes: number;
  totalBytes: number;
  status: string;
}

export interface FlasherLogger {
  log: (level: LogLevel, message: string) => void;
  rawWrite: (text: string) => void;
}
