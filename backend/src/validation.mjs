import {
  ALLOWED_IMAGE_MIMES,
  MAX_ATTACHMENT_BYTES,
  validateRepairPayload,
} from '../../src/repair/repairValidator.mjs';

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function stripControlChars(value) {
  return String(value ?? '').replace(/[\r\n\x00-\x1F\x7F]/g, ' ').trim();
}

/**
 * Verifies image file signature (magic bytes) against declared MIME type.
 * Prevents disguised HTML, SVG, or executable uploads.
 */
export function verifyImageMagicBytes(bytes, declaredMime) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12) {
    return false;
  }
  if (!ALLOWED_IMAGE_MIMES.has(declaredMime)) {
    return false;
  }
  if (bytes.length > MAX_ATTACHMENT_BYTES) {
    return false;
  }

  // JPEG: FF D8 FF
  if (declaredMime === 'image/jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (declaredMime === 'image/png') {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }

  // WebP: RIFF....WEBP
  if (declaredMime === 'image/webp') {
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }

  return false;
}

export function validateRepairSubmission(payload) {
  return validateRepairPayload(payload);
}
