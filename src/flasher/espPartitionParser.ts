export interface ExtractedStage {
  name: string;
  typeLabel: string;
  offset: number;
  hexOffset: string;
  bytes: Uint8Array;
  filename: string;
}

export interface PartitionEntry {
  name: string;
  type: number;
  subtype: number;
  typeLabel: string;
  offset: number;
  hexOffset: string;
  size: number;
}

const ESP_DATA_SUBTYPES: Record<number, string> = {
  0x00: 'ota',
  0x01: 'phy',
  0x02: 'nvs',
  0x03: 'coredump',
  0x04: 'nvs_keys',
  0x05: 'efuse',
  0x06: 'undefined',
  0x80: 'esphttpd',
  0x81: 'fat',
  0x82: 'spiffs',
  0x83: 'littlefs',
};

function readU32LE(u8: Uint8Array, off: number): number {
  return (u8[off] | (u8[off + 1] << 8) | (u8[off + 2] << 16) | (u8[off + 3] << 24)) >>> 0;
}

function writeU32LE(view: DataView, off: number, val: number): void {
  view.setUint32(off, val >>> 0, true);
}

function writeU16LE(view: DataView, off: number, val: number): void {
  view.setUint16(off, val & 0xffff, true);
}

const CRC32_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[i] = c >>> 0;
  }
  return t;
})();

export function crc32Bytes(u8: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i++) {
    c = CRC32_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function buildStoreZipBlob(
  entries: Array<{ name: string; data: Uint8Array | string }>
): Blob {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let localOffset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data =
      entry.data instanceof Uint8Array
        ? entry.data
        : encoder.encode(String(entry.data || ''));
    const crc = crc32Bytes(data);

    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    writeU32LE(lv, 0, 0x04034b50);
    writeU16LE(lv, 4, 20);
    writeU16LE(lv, 6, 0x0800);
    writeU16LE(lv, 8, 0);
    writeU16LE(lv, 10, 0);
    writeU16LE(lv, 12, 0x5c21);
    writeU32LE(lv, 14, crc);
    writeU32LE(lv, 18, data.length);
    writeU32LE(lv, 22, data.length);
    writeU16LE(lv, 26, nameBytes.length);
    writeU16LE(lv, 28, 0);
    lh.set(nameBytes, 30);
    localChunks.push(lh, data);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    writeU32LE(cv, 0, 0x02014b50);
    writeU16LE(cv, 4, 20);
    writeU16LE(cv, 6, 20);
    writeU16LE(cv, 8, 0x0800);
    writeU16LE(cv, 10, 0);
    writeU16LE(cv, 12, 0);
    writeU16LE(cv, 14, 0x5c21);
    writeU32LE(cv, 16, crc);
    writeU32LE(cv, 20, data.length);
    writeU32LE(cv, 24, data.length);
    writeU16LE(cv, 28, nameBytes.length);
    writeU16LE(cv, 30, 0);
    writeU16LE(cv, 32, 0);
    writeU16LE(cv, 34, 0);
    writeU16LE(cv, 36, 0);
    writeU32LE(cv, 38, 0);
    writeU32LE(cv, 42, localOffset);
    cd.set(nameBytes, 46);
    centralChunks.push(cd);
    localOffset += lh.length + data.length;
  }

  const centralLen = centralChunks.reduce((acc, c) => acc + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  writeU32LE(ev, 0, 0x06054b50);
  writeU32LE(ev, 4, 0);
  writeU16LE(ev, 8, entries.length);
  writeU16LE(ev, 10, entries.length);
  writeU32LE(ev, 12, centralLen);
  writeU32LE(ev, 16, localOffset);
  writeU16LE(ev, 20, 0);

  const blobParts: BlobPart[] = [
    ...localChunks.map((c) => c.slice().buffer),
    ...centralChunks.map((c) => c.slice().buffer),
    eocd.slice().buffer,
  ];
  return new Blob(blobParts, { type: 'application/zip' });
}

export function parseEspImageAt(
  u8: Uint8Array,
  start: number
): { incomplete: true; needAtLeast: number } | { incomplete: false; isAppDesc: boolean; length: number } | null {
  if (!u8 || start + 24 > u8.length || u8[start] !== 0xe9) return null;
  const segCount = u8[start + 1];
  if (segCount < 1 || segCount > 32) return null;
  const appendDigest = u8[start + 23] === 1;
  const isAppDesc = start + 36 <= u8.length && readU32LE(u8, start + 32) === 0xabcd5432;
  let pos = start + 24;
  for (let i = 0; i < segCount; i++) {
    if (pos + 8 > u8.length) return { incomplete: true, needAtLeast: pos + 8 };
    const segLen = readU32LE(u8, pos + 4);
    pos += 8 + segLen;
  }
  const rel = pos - start;
  const alignedRel = (rel + 16) & ~15;
  const totalLen = alignedRel + (appendDigest ? 32 : 0);
  if (start + totalLen > u8.length) return { incomplete: true, needAtLeast: start + totalLen };
  return { incomplete: false, isAppDesc, length: totalLen };
}

export function findPartitionTableOffset(u8: Uint8Array): number {
  if (u8.length >= 0x8020 && u8[0x8000] === 0xaa && u8[0x8001] === 0x50) return 0x8000;
  for (let off = 0x4000; off + 32 <= Math.min(u8.length, 0x10000); off += 0x1000) {
    if (u8[off] === 0xaa && u8[off + 1] === 0x50) return off;
  }
  return -1;
}

export function parsePartitionTableAt(
  u8: Uint8Array,
  tableOffset: number
): { parts: PartitionEntry[]; rawLen: number } {
  const parts: PartitionEntry[] = [];
  const maxScan = Math.min(u8.length, tableOffset + 0x1000);
  let rawLen = 0;

  for (let off = tableOffset; off + 32 <= maxScan; off += 32) {
    if (u8[off] === 0xaa && u8[off + 1] === 0x50) {
      const type = u8[off + 2];
      const subtype = u8[off + 3];
      const pOffset = readU32LE(u8, off + 4);
      const pSize = readU32LE(u8, off + 8);
      let name = '';
      for (let j = 0; j < 16; j++) {
        const c = u8[off + 12 + j];
        if (c === 0) break;
        name += String.fromCharCode(c);
      }
      let subtypeLabel = `0x${subtype.toString(16)}`;
      if (type === 0x00) {
        subtypeLabel =
          subtype === 0x00
            ? 'factory'
            : subtype >= 0x10 && subtype <= 0x1f
              ? `ota_${subtype - 0x10}`
              : 'app';
      } else if (type === 0x01) {
        subtypeLabel = ESP_DATA_SUBTYPES[subtype] || `data_0x${subtype.toString(16)}`;
      }
      parts.push({
        name: name || subtypeLabel,
        type,
        subtype,
        typeLabel: type === 0x00 ? `app:${subtypeLabel}` : `data:${subtypeLabel}`,
        offset: pOffset,
        hexOffset: `0x${pOffset.toString(16)}`,
        size: pSize,
      });
      rawLen = off - tableOffset + 32;
    } else if (u8[off] === 0xeb && u8[off + 1] === 0xeb) {
      rawLen = off - tableOffset + 32;
      break;
    } else {
      break;
    }
  }
  return { parts, rawLen };
}

export function hasNonFF(u8: Uint8Array, start = 0, len = u8.length): boolean {
  const end = Math.min(u8.length, start + len);
  for (let i = start; i < end; i++) {
    if (u8[i] !== 0xff) return true;
  }
  return false;
}

export function lastNonFFIndex(u8: Uint8Array, start: number, len: number): number {
  const end = Math.min(u8.length, start + len);
  for (let i = end - 1; i >= start; i--) {
    if (u8[i] !== 0xff) return i;
  }
  return -1;
}

export function parseExtractedStagesFromBuffer(
  fullDump: Uint8Array,
  totalBytes: number,
  filePrefix: string,
  includeFs: boolean
): ExtractedStage[] {
  const ptOffset = findPartitionTableOffset(fullDump);
  if (ptOffset < 0) return [];
  const ptParsed = parsePartitionTableAt(fullDump, ptOffset);
  const stages: ExtractedStage[] = [];

  for (const c of [0x1000, 0x0]) {
    const bi = parseEspImageAt(fullDump, c);
    if (bi && !bi.incomplete && !bi.isAppDesc) {
      stages.push({
        name: 'bootloader',
        typeLabel: 'bootloader',
        offset: c,
        hexOffset: `0x${c.toString(16)}`,
        bytes: fullDump.slice(c, c + bi.length),
        filename: `${filePrefix}_0x${c.toString(16)}_bootloader.bin`,
      });
      break;
    }
  }

  const ptLen = Math.min(fullDump.length - ptOffset, Math.max(0xc00, ptParsed.rawLen));
  stages.push({
    name: 'partitions',
    typeLabel: 'partition-table',
    offset: ptOffset,
    hexOffset: `0x${ptOffset.toString(16)}`,
    bytes: fullDump.slice(ptOffset, ptOffset + ptLen),
    filename: `${filePrefix}_0x${ptOffset.toString(16)}_partitions.bin`,
  });

  for (const p of ptParsed.parts) {
    if (p.offset >= totalBytes) continue;
    const avail = Math.min(p.size, fullDump.length - p.offset);
    const last = lastNonFFIndex(fullDump, p.offset, avail);
    if (last < 0) continue;
    if (p.type === 0x00) {
      const ai = parseEspImageAt(fullDump, p.offset);
      const len =
        ai && !ai.incomplete
          ? ai.length
          : Math.min(avail, (last - p.offset + 1 + 0xfff) & ~0xfff);
      stages.push({
        name: p.name,
        typeLabel: p.typeLabel,
        offset: p.offset,
        hexOffset: p.hexOffset,
        bytes: fullDump.slice(p.offset, p.offset + len),
        filename: `${filePrefix}_${p.hexOffset}_${p.name}.bin`,
      });
    } else if (p.subtype === 0x00) {
      stages.push({
        name: p.name,
        typeLabel: p.typeLabel,
        offset: p.offset,
        hexOffset: p.hexOffset,
        bytes: fullDump.slice(p.offset, p.offset + Math.min(avail, 0x2000)),
        filename: `${filePrefix}_${p.hexOffset}_${p.name}.bin`,
      });
    } else if (includeFs) {
      const len = Math.min(avail, (last - p.offset + 1 + 0xfff) & ~0xfff);
      stages.push({
        name: p.name,
        typeLabel: p.typeLabel,
        offset: p.offset,
        hexOffset: p.hexOffset,
        bytes: fullDump.slice(p.offset, p.offset + len),
        filename: `${filePrefix}_${p.hexOffset}_${p.name}.bin`,
      });
    }
  }

  return stages.sort((a, b) => a.offset - b.offset);
}

export function buildMergedFirmwareBuffer(stages: ExtractedStage[]): Uint8Array {
  if (stages.length === 0) return new Uint8Array(0);
  let maxEnd = 0;
  for (const st of stages) {
    maxEnd = Math.max(maxEnd, st.offset + st.bytes.length);
  }
  const merged = new Uint8Array(maxEnd);
  merged.fill(0xff);
  for (const st of stages) {
    merged.set(st.bytes, st.offset);
  }
  return merged;
}
