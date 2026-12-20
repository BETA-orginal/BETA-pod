/**
 * Lightweight zero-dependency ID3v2.3 / ID3v2.4 metadata parser
 * Supports UTF-8, UTF-16 (with BOM / BE), and ISO-8859-1 including Persian text
 * and embedded APIC album artwork extraction.
 */

export interface ParsedAudioTags {
  title?: string;
  artist?: string;
  album?: string;
  genre?: string;
  year?: number;
  artwork?: string;
}

function readSynchsafeInt(view: DataView, offset: number): number {
  return (
    ((view.getUint8(offset) & 0x7f) << 21) |
    ((view.getUint8(offset + 1) & 0x7f) << 14) |
    ((view.getUint8(offset + 2) & 0x7f) << 7) |
    (view.getUint8(offset + 3) & 0x7f)
  );
}

function decodeText(bytes: Uint8Array, encoding: number): string {
  try {
    if (encoding === 0) {
      return new TextDecoder('iso-8859-1').decode(bytes).replace(/\0/g, '').trim();
    }
    if (encoding === 1) {
      // UTF-16 with BOM
      if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
        return new TextDecoder('utf-16le').decode(bytes.subarray(2)).replace(/\0/g, '').trim();
      }
      if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
        return new TextDecoder('utf-16be').decode(bytes.subarray(2)).replace(/\0/g, '').trim();
      }
      return new TextDecoder('utf-16le').decode(bytes).replace(/\0/g, '').trim();
    }
    if (encoding === 2) {
      return new TextDecoder('utf-16be').decode(bytes).replace(/\0/g, '').trim();
    }
    return new TextDecoder('utf-8').decode(bytes).replace(/\0/g, '').trim();
  } catch {
    return '';
  }
}

function arrayBufferToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export async function parseAudioFileMetadata(
  file: File,
  opts?: { skipDurationProbe?: boolean },
): Promise<{
  tags: ParsedAudioTags;
  duration: number;
}> {
  const tags: ParsedAudioTags = {};

  // Parse ID3v2 header if present (read 10-byte header first for fast scanning)
  try {
    if (file.size >= 10) {
      const headerBuf = await file.slice(0, 10).arrayBuffer();
      const headerBytes = new Uint8Array(headerBuf);
      if (
        headerBytes[0] === 0x49 && // 'I'
        headerBytes[1] === 0x44 && // 'D'
        headerBytes[2] === 0x33    // '3'
      ) {
        const headerView = new DataView(headerBuf);
        const declaredSize = readSynchsafeInt(headerView, 6);
        const maxBytes = Math.min(file.size, Math.max(10, Math.min(declaredSize + 10, 1024 * 1024 * 2)));
        const buffer = await file.slice(0, maxBytes).arrayBuffer();
        const view = new DataView(buffer);
        const bytes = new Uint8Array(buffer);
        const majorVersion = bytes[3];
        const tagSize = Math.min(declaredSize, bytes.length - 10);
        let offset = 10;

      // Skip extended header if flag is set (0x40)
      const flags = bytes[5];
      if ((flags & 0x40) !== 0 && offset + 4 <= bytes.length) {
        const extSize =
          majorVersion === 4
            ? readSynchsafeInt(view, offset)
            : view.getUint32(offset, false);
        offset += majorVersion === 4 ? extSize : extSize + 4;
      }

      while (offset + 10 <= 10 + tagSize) {
        const frameId = String.fromCharCode(
          bytes[offset],
          bytes[offset + 1],
          bytes[offset + 2],
          bytes[offset + 3],
        );

        if (!/^[A-Z0-9]{4}$/.test(frameId)) break;

        const frameSize =
          majorVersion === 4
            ? readSynchsafeInt(view, offset + 4)
            : view.getUint32(offset + 4, false);

        if (frameSize <= 0 || offset + 10 + frameSize > bytes.length) break;

        const frameData = bytes.subarray(offset + 10, offset + 10 + frameSize);

        if (frameId === 'TIT2') {
          tags.title = decodeText(frameData.subarray(1), frameData[0]);
        } else if (frameId === 'TPE1') {
          tags.artist = decodeText(frameData.subarray(1), frameData[0]);
        } else if (frameId === 'TALB') {
          tags.album = decodeText(frameData.subarray(1), frameData[0]);
        } else if (frameId === 'TCON') {
          const rawGenre = decodeText(frameData.subarray(1), frameData[0]);
          tags.genre = rawGenre.replace(/^\(\d+\)\s*/, '').trim() || rawGenre;
        } else if (frameId === 'TDRC' || frameId === 'TYER') {
          const yearText = decodeText(frameData.subarray(1), frameData[0]);
          const parsed = parseInt(yearText.slice(0, 4), 10);
          if (parsed > 1900 && parsed < 2100) tags.year = parsed;
        } else if (frameId === 'APIC' && !tags.artwork && frameData.length > 16) {
          const encoding = frameData[0];
          let idx = 1;
          while (idx < frameData.length && frameData[idx] !== 0) idx++;
          const mime =
            new TextDecoder('iso-8859-1').decode(frameData.subarray(1, idx)).trim() ||
            'image/jpeg';
          idx += 2; // null terminator + picture type byte
          // Skip description string
          if (encoding === 1 || encoding === 2) {
            while (idx + 1 < frameData.length && !(frameData[idx] === 0 && frameData[idx + 1] === 0)) {
              idx += 2;
            }
            idx += 2;
          } else {
            while (idx < frameData.length && frameData[idx] !== 0) idx++;
            idx += 1;
          }
          if (idx < frameData.length) {
            const imgBytes = frameData.subarray(idx);
            if (imgBytes.length > 128 && imgBytes.length < 1.5 * 1024 * 1024) {
              const safeMime = mime.startsWith('image/') ? mime : 'image/jpeg';
              tags.artwork = `data:${safeMime};base64,${arrayBufferToBase64(imgBytes)}`;
            }
          }
        }

        offset += 10 + frameSize;
      }
      }
    }
  } catch {
    // Gracefully fall back to filename metadata
  }

  // Fallback parse from filename ("Artist - Title.ext")
  const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
  if (!tags.title) {
    const parts = cleanName.split(/\s+[-–—]\s+/);
    if (parts.length >= 2) {
      if (!tags.artist) tags.artist = parts[0].trim();
      tags.title = parts.slice(1).join(' - ').trim();
    } else {
      tags.title = cleanName || 'Untitled Track';
    }
  }
  if (!tags.artist) tags.artist = 'Local Artist';
  if (!tags.album) tags.album = 'Imported Library';
  if (!tags.genre) tags.genre = 'Local';

  if (opts?.skipDurationProbe) {
    return { tags, duration: 0 };
  }

  // Read audio duration via temporary HTMLAudioElement (short timeout for snappy bulk scan)
  const duration = await new Promise<number>((resolve) => {
    let settled = false;
    let url = '';
    const audio = new Audio();
    audio.preload = 'metadata';
    const finish = (value: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      try {
        audio.onloadedmetadata = null;
        audio.onerror = null;
        audio.src = '';
        if (url) URL.revokeObjectURL(url);
      } catch {
        // Ignore cleanup errors
      }
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(0), 1200);
    try {
      url = URL.createObjectURL(file);
      audio.onloadedmetadata = () => {
        finish(Number.isFinite(audio.duration) ? audio.duration : 0);
      };
      audio.onerror = () => finish(0);
      audio.src = url;
    } catch {
      finish(0);
    }
  });

  return { tags, duration };
}
