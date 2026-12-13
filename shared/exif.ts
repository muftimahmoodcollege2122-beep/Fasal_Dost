// ─────────────────────────────────────────────────────────────────────────────
// shared/exif.ts
// Lightweight Pure-TypeScript JPEG EXIF Parser (GPS + Original Capture Time)
// Works identically in Browser (ArrayBuffer/Uint8Array) and Node.js
// Never fabricates coordinates or timestamps when EXIF tags are absent.
// ─────────────────────────────────────────────────────────────────────────────

export interface ExtractedExifMetadata {
  exifPresent: boolean;
  hasGps: boolean;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  altitudeMeters: number | null;
  imageCapturedAt: string | null; // ISO-like timestamp preserving original local capture clock + offset if present
  originalTimezoneOffset: string | null; // e.g. '+05:00', '-03:00', 'Z'
  cameraMake?: string | null;
  cameraModel?: string | null;
}

const EMPTY_EXIF: ExtractedExifMetadata = {
  exifPresent: false,
  hasGps: false,
  latitude: null,
  longitude: null,
  accuracyMeters: null,
  altitudeMeters: null,
  imageCapturedAt: null,
  originalTimezoneOffset: null,
};

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  const max = Math.min(view.byteLength, offset + length);
  for (let i = offset; i < max; i++) {
    const code = view.getUint8(i);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out.trim();
}

function readRational(view: DataView, offset: number, littleEndian: boolean): number | null {
  if (offset + 8 > view.byteLength) return null;
  const num = view.getUint32(offset, littleEndian);
  const den = view.getUint32(offset + 4, littleEndian);
  if (den === 0) return null;
  return num / den;
}

function formatExifDateToIso(rawDate: string, rawOffset?: string | null): string | null {
  // Standard EXIF format: "YYYY:MM:DD HH:MM:SS"
  const m = rawDate.trim().match(/^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/);
  if (!m) return null;
  const base = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
  if (rawOffset && /^([+-]\d{2}:\d{2}|Z)$/.test(rawOffset.trim())) {
    return `${base}${rawOffset.trim()}`;
  }
  return base;
}

function getTagValueOffset(
  view: DataView,
  tiffStart: number,
  entryOffset: number,
  type: number,
  count: number,
  littleEndian: boolean
): number | null {
  const typeSizes: Record<number, number> = {
    1: 1, // BYTE
    2: 1, // ASCII
    3: 2, // SHORT
    4: 4, // LONG
    5: 8, // RATIONAL
    7: 1, // UNDEFINED
    9: 4, // SLONG
    10: 8, // SRATIONAL
  };
  const byteSize = (typeSizes[type] || 1) * count;
  if (byteSize <= 4) {
    return entryOffset + 8;
  }
  if (entryOffset + 12 > view.byteLength) return null;
  return tiffStart + view.getUint32(entryOffset + 8, littleEndian);
}

export function extractExifFromBytes(bytes: Uint8Array): ExtractedExifMetadata {
  if (!bytes || bytes.length < 12) return { ...EMPTY_EXIF };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Verify JPEG SOI marker (0xFFD8)
  if (view.getUint16(0, false) !== 0xffd8) {
    return { ...EMPTY_EXIF };
  }

  let offset = 2;
  let tiffStart = -1;

  while (offset + 4 < view.byteLength) {
    if (view.getUint8(offset) !== 0xff) break;
    const marker = view.getUint8(offset + 1);
    if (marker === 0xda || marker === 0xd9) break; // SOS / EOI
    const segmentLength = view.getUint16(offset + 2, false);
    if (segmentLength < 2) break;

    if (marker === 0xe1 && offset + 10 <= view.byteLength) {
      const header = readAscii(view, offset + 4, 6);
      if (header === 'Exif') {
        tiffStart = offset + 10;
        break;
      }
    }
    offset += 2 + segmentLength;
  }

  if (tiffStart < 0 || tiffStart + 8 > view.byteLength) {
    return { ...EMPTY_EXIF };
  }

  const byteOrder = view.getUint16(tiffStart, false);
  const littleEndian = byteOrder === 0x4949;
  if (byteOrder !== 0x4949 && byteOrder !== 0x4d4d) {
    return { ...EMPTY_EXIF };
  }

  const firstIfdOffset = view.getUint32(tiffStart + 4, littleEndian);
  const ifd0Start = tiffStart + firstIfdOffset;
  if (ifd0Start + 2 > view.byteLength) return { ...EMPTY_EXIF };

  let exifIfdOffset: number | null = null;
  let gpsIfdOffset: number | null = null;
  let cameraMake: string | null = null;
  let cameraModel: string | null = null;
  let dateTimeIfd0: string | null = null;

  const parseIfd = (
    ifdStart: number,
    onTag: (tag: number, type: number, count: number, valueOffset: number, entryOffset: number) => void
  ) => {
    if (ifdStart + 2 > view.byteLength) return;
    const entries = view.getUint16(ifdStart, littleEndian);
    for (let i = 0; i < entries; i++) {
      const entryOffset = ifdStart + 2 + i * 12;
      if (entryOffset + 12 > view.byteLength) break;
      const tag = view.getUint16(entryOffset, littleEndian);
      const type = view.getUint16(entryOffset + 2, littleEndian);
      const count = view.getUint32(entryOffset + 4, littleEndian);
      const valueOffset = getTagValueOffset(view, tiffStart, entryOffset, type, count, littleEndian);
      if (valueOffset !== null) {
        onTag(tag, type, count, valueOffset, entryOffset);
      }
    }
  };

  parseIfd(ifd0Start, (tag, _type, count, valOff) => {
    if (tag === 0x010f) cameraMake = readAscii(view, valOff, count) || null;
    if (tag === 0x0110) cameraModel = readAscii(view, valOff, count) || null;
    if (tag === 0x0132) dateTimeIfd0 = readAscii(view, valOff, count) || null;
    if (tag === 0x8769 && valOff + 4 <= view.byteLength) {
      exifIfdOffset = tiffStart + view.getUint32(valOff, littleEndian);
    }
    if (tag === 0x8825 && valOff + 4 <= view.byteLength) {
      gpsIfdOffset = tiffStart + view.getUint32(valOff, littleEndian);
    }
  });

  let dateTimeOriginal: string | null = null;
  let offsetTimeOriginal: string | null = null;

  if (exifIfdOffset !== null) {
    parseIfd(exifIfdOffset, (tag, _type, count, valOff) => {
      if (tag === 0x9003) dateTimeOriginal = readAscii(view, valOff, count) || null;
      if (tag === 0x9011) offsetTimeOriginal = readAscii(view, valOff, count) || null;
      if (tag === 0x9010 && !offsetTimeOriginal) {
        offsetTimeOriginal = readAscii(view, valOff, count) || null;
      }
    });
  }

  let latRef = '';
  let lngRef = '';
  let latDms: [number, number, number] | null = null;
  let lngDms: [number, number, number] | null = null;
  let altitudeMeters: number | null = null;
  let accuracyMeters: number | null = null;

  if (gpsIfdOffset !== null) {
    parseIfd(gpsIfdOffset, (tag, _type, count, valOff) => {
      if (tag === 0x0001) latRef = readAscii(view, valOff, count).toUpperCase();
      if (tag === 0x0003) lngRef = readAscii(view, valOff, count).toUpperCase();
      if (tag === 0x0002 && count >= 3) {
        const d = readRational(view, valOff, littleEndian);
        const m = readRational(view, valOff + 8, littleEndian);
        const s = readRational(view, valOff + 16, littleEndian);
        if (d !== null && m !== null && s !== null) latDms = [d, m, s];
      }
      if (tag === 0x0004 && count >= 3) {
        const d = readRational(view, valOff, littleEndian);
        const m = readRational(view, valOff + 8, littleEndian);
        const s = readRational(view, valOff + 16, littleEndian);
        if (d !== null && m !== null && s !== null) lngDms = [d, m, s];
      }
      if (tag === 0x0006) {
        altitudeMeters = readRational(view, valOff, littleEndian);
      }
      if (tag === 0x001f) {
        // GPSHPositioningError (meters)
        accuracyMeters = readRational(view, valOff, littleEndian);
      } else if (tag === 0x000b && accuracyMeters === null) {
        // GPSDOP approximation if positioning error not present
        const dop = readRational(view, valOff, littleEndian);
        if (dop !== null && dop > 0) accuracyMeters = Math.round(dop * 5 * 10) / 10;
      }
    });
  }

  let latitude: number | null = null;
  let longitude: number | null = null;
  if (latDms && lngDms) {
    const rawLat = latDms[0] + latDms[1] / 60 + latDms[2] / 3600;
    const rawLng = lngDms[0] + lngDms[1] / 60 + lngDms[2] / 3600;
    if (Number.isFinite(rawLat) && Number.isFinite(rawLng) && rawLat <= 90 && rawLng <= 180) {
      latitude = Math.round((latRef === 'S' ? -rawLat : rawLat) * 1e6) / 1e6;
      longitude = Math.round((lngRef === 'W' ? -rawLng : rawLng) * 1e6) / 1e6;
    }
  }

  const rawTimestamp = dateTimeOriginal || dateTimeIfd0;
  const imageCapturedAt = rawTimestamp
    ? formatExifDateToIso(rawTimestamp, offsetTimeOriginal)
    : null;

  return {
    exifPresent: true,
    hasGps: latitude !== null && longitude !== null,
    latitude,
    longitude,
    accuracyMeters,
    altitudeMeters: altitudeMeters !== null ? Math.round(altitudeMeters * 10) / 10 : null,
    imageCapturedAt,
    originalTimezoneOffset: offsetTimeOriginal || null,
    cameraMake,
    cameraModel,
  };
}

export function extractExifFromBase64(imageBase64: string): ExtractedExifMetadata {
  if (!imageBase64 || typeof imageBase64 !== 'string') return { ...EMPTY_EXIF };
  const clean = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
  try {
    if (typeof Buffer !== 'undefined') {
      const buf = Buffer.from(clean, 'base64');
      return extractExifFromBytes(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
    }
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return extractExifFromBytes(bytes);
  } catch {
    return { ...EMPTY_EXIF };
  }
}
