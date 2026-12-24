export const PNG_SIGNATURE = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

export const PNG_DATA_CHUNK = 'stAb';

interface PngChunk {
  offset: number;
  dataStart: number;
  length: number;
  type: string;
}

type ArrayBufferBytes = Uint8Array<ArrayBuffer>;

function ownedBytes(data: Uint8Array): ArrayBufferBytes {
  const copy = new Uint8Array(data.length);
  copy.set(data);
  return copy;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let value = i;
    for (let bit = 0; bit < 8; bit++) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[i] = value >>> 0;
  }
  return table;
})();

function crc32(typeBytes: Uint8Array, data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of typeBytes) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  for (const byte of data) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function readUint32(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function writeUint32(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = (value >>> 24) & 0xff;
  bytes[offset + 1] = (value >>> 16) & 0xff;
  bytes[offset + 2] = (value >>> 8) & 0xff;
  bytes[offset + 3] = value & 0xff;
}

function isPngSignature(bytes: Uint8Array): boolean {
  return (
    bytes.length >= PNG_SIGNATURE.length &&
    PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)
  );
}

function scanPngChunks(bytes: Uint8Array): PngChunk[] {
  if (!isPngSignature(bytes)) {
    throw new Error('Not a PNG file');
  }

  const chunks: PngChunk[] = [];
  let offset = PNG_SIGNATURE.length;
  while (offset < bytes.length) {
    if (offset + 12 > bytes.length) {
      throw new Error('Invalid PNG: truncated chunk header');
    }
    const length = readUint32(bytes, offset);
    const dataStart = offset + 8;
    const chunkEnd = dataStart + length + 4;
    if (chunkEnd > bytes.length) {
      throw new Error('Invalid PNG: truncated chunk data');
    }
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7]
    );
    chunks.push({ offset, dataStart, length, type });
    offset = chunkEnd;
    if (type === 'IEND') return chunks;
  }
  throw new Error('Invalid PNG: missing IEND');
}

async function gzip(data: Uint8Array): Promise<ArrayBufferBytes> {
  const stream = new Blob([ownedBytes(data)])
    .stream()
    .pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function gunzip(data: Uint8Array): Promise<ArrayBufferBytes> {
  const stream = new Blob([ownedBytes(data)])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function encodeChunk(type: string, payload: Uint8Array): ArrayBufferBytes {
  if (payload.length > 0x7fffffff) {
    throw new Error('PNG data chunk is too large');
  }
  const typeBytes = Uint8Array.from(type, (char) => char.charCodeAt(0));
  const chunk = new Uint8Array(12 + payload.length);
  writeUint32(chunk, 0, payload.length);
  chunk.set(typeBytes, 4);
  chunk.set(payload, 8);
  writeUint32(chunk, 8 + payload.length, crc32(typeBytes, payload));
  return chunk;
}

export async function writePngData(png: Blob, data: Uint8Array): Promise<Blob> {
  const bytes = new Uint8Array(await png.arrayBuffer());
  const chunks = scanPngChunks(bytes);
  const iend = chunks[chunks.length - 1];
  const chunk = encodeChunk(PNG_DATA_CHUNK, await gzip(data));
  return new Blob(
    [bytes.subarray(0, iend.offset), chunk, bytes.subarray(iend.offset)],
    { type: 'image/png' }
  );
}

export async function readPngData(png: Blob): Promise<Uint8Array | null> {
  const bytes = new Uint8Array(await png.arrayBuffer());
  const chunks = scanPngChunks(bytes);
  const chunk = chunks.find((item) => item.type === PNG_DATA_CHUNK);
  if (!chunk) return null;

  const typeBytes = bytes.subarray(chunk.offset + 4, chunk.offset + 8);
  const data = bytes.subarray(chunk.dataStart, chunk.dataStart + chunk.length);
  const storedCrc = readUint32(bytes, chunk.dataStart + chunk.length);
  if (crc32(typeBytes, data) !== storedCrc) {
    throw new Error('Invalid PNG: data chunk CRC mismatch');
  }
  if (data.length === 0) {
    throw new Error('Invalid PNG: empty data chunk');
  }
  return gunzip(data);
}
