import type { FlasherLogger } from '../types';

export const AMEBAD_NAK: number;
export const AMEBAD_ENQ: number;
export const AMEBAD_ACK: number;
export const AMEBAD_SOH_1K: number;
export const AMEBAD_PING: number;
export const AMEBAD_CMD_RESET: number;
export const AMEBAD_CMD_ERASE: number;
export const AMEBAD_CMD_FLASH_MODE: number;
export const AMEBAD_FLASH_SECTOR_SIZE: number;
export const AMEBAD_DEFAULT_FLASH_SIZE: number;
export const AMEBAD_BLOCK_SIZE: number;
export const AMEBAD_BAUD_CODES: Record<number, number>;

export function buildAmebaDBlock(
  blockNumber: number,
  address: number,
  payloadChunk: Uint8Array
): Uint8Array;

export function detectAmebaDNakStream(bytes: Uint8Array): boolean;
export function buildAmebaDEraseCommand(flashOffset: number, sizeBytes: number): Uint8Array;
export function normalizeAmebaFlashAddress(offset: number): number;
export function buildBaudNegotiationFrame(baudRate: number): Uint8Array;

export class AmebaDSerialAdapter {
  isOpen: boolean;
  currentBaudRate: number;
  constructor(port: SerialPort, logger: FlasherLogger);
  open(baudRate?: number): Promise<void>;
  close(): Promise<void>;
  attemptAutoDownloadMode(sequence?: 'A' | 'B'): Promise<void>;
  rebootDevice(): Promise<void>;
  probeDownloadMode(): Promise<boolean>;
  sendImageBlocks(
    imageData: Uint8Array,
    baseAddress: number,
    onProgress?: (written: number, total: number) => void
  ): Promise<void>;
  initFlashloader(
    flashloaderData: Uint8Array,
    onUploadProgress?: (written: number, total: number) => void
  ): Promise<void>;
  eraseFlashRange(
    flashloaderData: Uint8Array,
    startOffset?: number,
    totalSizeBytes?: number,
    onProgress?: (percent: number, status: string) => void
  ): Promise<void>;
  eraseRangeWithActiveLoader(
    startOffset: number,
    totalSizeBytes: number,
    onProgress?: (percent: number, status: string) => void
  ): Promise<void>;
}

export function normalizeMacAddress(raw: string): string | null;
export function parseAmebaNormalBootOutput(text: string): {
  wifiMac: string | null;
  bleMac: string | null;
  arch: string | null;
};
