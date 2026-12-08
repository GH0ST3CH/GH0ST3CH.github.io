import type { ChipFamily, FirmwareFileEntry, ValidationResult } from './types';

export function parseHexOffset(raw: string): {
  valid: boolean;
  value: number | null;
  error: string | null;
};

export function formatBytes(bytes: number): string;

export function validateFirmwareFiles(
  files: FirmwareFileEntry[],
  flashSizeBytes?: number | null,
  family?: ChipFamily
): ValidationResult;
