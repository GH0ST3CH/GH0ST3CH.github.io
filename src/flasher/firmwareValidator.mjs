const ALLOWED_EXTENSIONS = ['.bin', '.img'];
const BLOCKED_EXTENSIONS = [
  '.exe',
  '.dll',
  '.sh',
  '.bat',
  '.ps1',
  '.js',
  '.ts',
  '.html',
  '.htm',
  '.svg',
  '.pdf',
  '.zip',
];

/**
 * Parses a hexadecimal flash offset string (e.g. "0x1000" or "0x08000000").
 * Returns { valid, value, error }.
 */
export function parseHexOffset(raw) {
  if (typeof raw !== 'string') {
    return { valid: false, value: null, error: 'Offset must be a string.' };
  }
  const trimmed = raw.trim();
  if (!/^0x[0-9a-fA-F]{1,8}$/.test(trimmed)) {
    return {
      valid: false,
      value: null,
      error: `Invalid hex offset "${trimmed}". Expected format like 0x1000 or 0x10000.`,
    };
  }
  const value = Number.parseInt(trimmed, 16);
  if (!Number.isSafeInteger(value) || value < 0 || value > 0xffffffff) {
    return {
      valid: false,
      value: null,
      error: `Offset "${trimmed}" is out of 32-bit addressable range.`,
    };
  }
  return { valid: true, value, error: null };
}

/**
 * Formats a byte count into human-readable units.
 */
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Validates queued firmware files for format, size, hex offsets,
 * overlapping address ranges, and flash memory boundaries.
 */
export function validateFirmwareFiles(files, flashSizeBytes = null, family = 'espressif') {
  const errors = [];
  const warnings = [];

  if (!Array.isArray(files) || files.length === 0) {
    errors.push('No firmware files selected.');
    return { valid: false, errors, warnings };
  }

  const resolvedRanges = [];

  for (const entry of files) {
    const name = String(entry.fileName || 'unnamed');
    const lower = name.toLowerCase();

    if (BLOCKED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      errors.push(`Unsupported or unsafe file format: "${name}". Only raw binary (.bin / .img) images are permitted.`);
      continue;
    }

    if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      errors.push(`Unsupported firmware extension for "${name}". Expected .bin or .img.`);
    }

    if (!entry.data || !(entry.data instanceof Uint8Array) || entry.sizeBytes <= 0) {
      errors.push(`Firmware file "${name}" is empty (0 bytes).`);
      continue;
    }

    // Flashloader for AmebaD loads into RAM, skip flash-offset overlap checks if marked flashloader
    if (entry.role === 'flashloader') {
      continue;
    }

    const parsed = parseHexOffset(entry.offsetHex);
    if (!parsed.valid) {
      errors.push(`File "${name}": ${parsed.error}`);
      continue;
    }

    const start = parsed.value;
    const end = start + entry.sizeBytes;

    if (family === 'espressif') {
      if (start % 0x1000 !== 0) {
        warnings.push(
          `File "${name}" offset 0x${start.toString(16)} is not 4 KB sector-aligned (0x1000).`
        );
      }
      if (flashSizeBytes !== null && end > flashSizeBytes) {
        errors.push(
          `File "${name}" (0x${start.toString(16)}–0x${end.toString(16)}) exceeds detected flash size (${formatBytes(flashSizeBytes)}).`
        );
      }
    } else if (family === 'realtek-amebad') {
      const amebaStart = 0x08000000;
      const amebaEnd = amebaStart + (flashSizeBytes || 2 * 1024 * 1024);
      if (start < amebaStart || end > amebaEnd) {
        warnings.push(
          `File "${name}" range (0x${start.toString(16)}–0x${end.toString(16)}) is outside standard AmebaD flash window (0x08000000–0x${amebaEnd.toString(16)}).`
        );
      }
    }

    resolvedRanges.push({
      fileName: name,
      start,
      end,
    });
  }

  // Check overlapping address ranges
  resolvedRanges.sort((a, b) => a.start - b.start);
  for (let i = 0; i < resolvedRanges.length - 1; i++) {
    const curr = resolvedRanges[i];
    const next = resolvedRanges[i + 1];
    if (curr.end > next.start) {
      errors.push(
        `Overlapping flash range: "${curr.fileName}" (ends at 0x${curr.end.toString(16)}) overlaps "${next.fileName}" (starts at 0x${next.start.toString(16)}).`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
