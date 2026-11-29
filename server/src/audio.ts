// How long is an uploaded recording? Read from the audio container itself, never from what the browser says.
// Supported: WebM/Matroska (Chrome and Android MediaRecorder), Ogg Opus (Firefox), WAV, MP3.
// Anything else returns null, and the server refuses it (the app then falls back to browser listening).

const u8 = (b: Buffer, i: number) => b[i] ?? 0;

// ---------- WebM / Matroska (EBML) ----------

const EBML = { header: 0x1a45dfa3, segment: 0x18538067, info: 0x1549a966, timecodeScale: 0x2ad7b1, duration: 0x4489, cluster: 0x1f43b675, timecode: 0xe7, simpleBlock: 0xa3, blockGroup: 0xa0, block: 0xa1, blockDuration: 0x9b, tracks: 0x1654ae6b };
/** Elements whose children we read; every other element is skipped whole. */
const MASTERS = new Set([EBML.segment, EBML.info, EBML.cluster, EBML.blockGroup]);

function readId(b: Buffer, p: number): [number, number] | null {
  const first = u8(b, p);
  let len = 1;
  while (len <= 4 && !(first & (0x80 >> (len - 1)))) len++;
  if (len > 4 || p + len > b.length) return null;
  let id = 0;
  for (let i = 0; i < len; i++) id = id * 256 + u8(b, p + i);
  return [id, len];
}

/** A size vint. Returns [value, length]; value -1 means "unknown size" (live recordings use it). */
function readSize(b: Buffer, p: number): [number, number] | null {
  const first = u8(b, p);
  let len = 1;
  while (len <= 8 && !(first & (0x80 >> (len - 1)))) len++;
  if (len > 8 || p + len > b.length) return null;
  let v = first & (0xff >> len);
  let allOnes = v === 0xff >> len;
  for (let i = 1; i < len; i++) {
    const x = u8(b, p + i);
    if (x !== 0xff) allOnes = false;
    v = v * 256 + x;
  }
  return [allOnes ? -1 : v, len];
}

const readUint = (b: Buffer, p: number, n: number) => {
  let v = 0;
  for (let i = 0; i < n; i++) v = v * 256 + u8(b, p + i);
  return v;
};

function webmSeconds(b: Buffer): number | null {
  if (b.readUInt32BE(0) !== EBML.header) return null;
  let scale = 1_000_000; // ns per timecode tick (Matroska default)
  let declared = 0;
  let clusterTc = 0;
  let maxTc = 0;
  let sawBlock = false;
  let p = 0;
  while (p < b.length) {
    const id = readId(b, p);
    if (!id) break;
    const size = readSize(b, p + id[1]);
    if (!size) break;
    const start = p + id[1] + size[1];
    const end = size[0] < 0 ? b.length : Math.min(b.length, start + size[0]);
    if (MASTERS.has(id[0])) {
      p = start; // read the children in place
      continue;
    }
    switch (id[0]) {
      case EBML.timecodeScale:
        scale = readUint(b, start, end - start) || scale;
        break;
      case EBML.duration:
        declared = end - start === 8 ? b.readDoubleBE(start) : end - start === 4 ? b.readFloatBE(start) : 0;
        break;
      case EBML.timecode:
        clusterTc = readUint(b, start, end - start);
        break;
      case EBML.simpleBlock:
      case EBML.block: {
        const track = readSize(b, start);
        if (track && start + track[1] + 2 <= end) {
          const rel = b.readInt16BE(start + track[1]);
          maxTc = Math.max(maxTc, clusterTc + rel);
          sawBlock = true;
        }
        break;
      }
    }
    if (size[0] < 0) break; // an unknown-size element we do not read: nothing after it can be found
    p = end;
  }
  if (!sawBlock && !declared) return null;
  // the last block starts at maxTc and lasts about one Opus frame (20 ms)
  const fromBlocks = sawBlock ? (maxTc * scale) / 1e9 + 0.02 : 0;
  return Math.max(fromBlocks, (declared * scale) / 1e9);
}

// ---------- Ogg Opus ----------

function oggOpusSeconds(b: Buffer): number | null {
  if (b.toString("latin1", 0, 4) !== "OggS") return null;
  const head = b.indexOf("OpusHead", 0, "latin1");
  if (head < 0) return null;
  const preSkip = b.readUInt16LE(head + 10);
  const last = b.lastIndexOf("OggS", b.length - 1, "latin1");
  if (last < 0 || last + 14 > b.length) return null;
  const granule = Number(b.readBigInt64LE(last + 6));
  if (granule < 0) return null;
  return Math.max(0, granule - preSkip) / 48_000;
}

// ---------- WAV ----------

function wavSeconds(b: Buffer): number | null {
  if (b.toString("latin1", 0, 4) !== "RIFF" || b.toString("latin1", 8, 12) !== "WAVE") return null;
  let byteRate = 0;
  let p = 12;
  while (p + 8 <= b.length) {
    const id = b.toString("latin1", p, p + 4);
    const size = b.readUInt32LE(p + 4);
    if (id === "fmt " && p + 16 <= b.length) byteRate = b.readUInt32LE(p + 16);
    if (id === "data") {
      if (!byteRate) return null;
      // a streaming writer may leave the size unset: count the bytes actually sent
      const bytes = Math.min(size, b.length - (p + 8));
      return bytes / byteRate;
    }
    p += 8 + size + (size % 2);
  }
  return null;
}

// ---------- MP3 ----------

const MP3_BITRATES: Record<string, number[]> = {
  "1-1": [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
  "1-2": [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
  "1-3": [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  "2-1": [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
  "2-2": [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
const MP3_RATES: Record<number, number[]> = { 1: [44100, 48000, 32000], 2: [22050, 24000, 16000], 25: [11025, 12000, 8000] };

function mp3Seconds(b: Buffer): number | null {
  let p = 0;
  if (b.toString("latin1", 0, 3) === "ID3" && b.length > 10) {
    p = 10 + ((u8(b, 6) & 0x7f) << 21 | (u8(b, 7) & 0x7f) << 14 | (u8(b, 8) & 0x7f) << 7 | (u8(b, 9) & 0x7f));
  }
  let seconds = 0;
  let frames = 0;
  while (p + 4 <= b.length) {
    if (u8(b, p) !== 0xff || (u8(b, p + 1) & 0xe0) !== 0xe0) {
      if (frames) break; // frames run back to back: anything else ends the audio (e.g. a trailing tag)
      if (p > 4096) return null; // no frame near the start: not MP3
      p++;
      continue;
    }
    const vBits = (u8(b, p + 1) >> 3) & 3;
    const lBits = (u8(b, p + 1) >> 1) & 3;
    const version = vBits === 3 ? 1 : vBits === 2 ? 2 : vBits === 0 ? 25 : 0;
    const layer = lBits === 3 ? 1 : lBits === 2 ? 2 : lBits === 1 ? 3 : 0;
    const brIdx = u8(b, p + 2) >> 4;
    const srIdx = (u8(b, p + 2) >> 2) & 3;
    const pad = (u8(b, p + 2) >> 1) & 1;
    if (!version || !layer || brIdx === 0 || brIdx === 15 || srIdx === 3) {
      if (frames) break;
      p++;
      continue;
    }
    const table = MP3_BITRATES[`${version === 1 ? 1 : 2}-${version === 1 ? layer : layer === 1 ? 1 : 2}`];
    const kbps = table[brIdx];
    const rate = MP3_RATES[version][srIdx];
    const samples = layer === 1 ? 384 : layer === 2 || version === 1 ? 1152 : 576;
    const len = layer === 1 ? (Math.floor((12 * kbps * 1000) / rate) + pad) * 4 : Math.floor(((samples / 8) * kbps * 1000) / rate) + pad;
    if (len < 4) {
      p++;
      continue;
    }
    seconds += samples / rate;
    frames++;
    p += len;
  }
  return frames ? seconds : null;
}

/** Seconds of audio in the upload, read from the container. Null if the format is not one we can read. */
export function audioSeconds(b: Buffer): number | null {
  if (b.length < 12) return null;
  return webmSeconds(b) ?? oggOpusSeconds(b) ?? wavSeconds(b) ?? mp3Seconds(b);
}
