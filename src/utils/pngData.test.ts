import { describe, expect, it } from 'vitest';
import {
  PNG_DATA_CHUNK,
  PNG_SIGNATURE,
  readPngData,
  writePngData,
} from './pngData';
import { createPngFixture } from '../test/pngFixture';

const IEND_CHUNK_SIZE = 12;

function pngBytes(png: Blob): Promise<Uint8Array<ArrayBuffer>> {
  return png.arrayBuffer().then((buffer) => new Uint8Array(buffer));
}

function pngBlob(): Blob {
  return new Blob([createPngFixture()], { type: 'image/png' });
}

function iendOffset(bytes: Uint8Array): number {
  return bytes.length - IEND_CHUNK_SIZE;
}

describe('PNG data chunks', () => {
  it('round-trips UTF-8 data', async () => {
    const data = new TextEncoder().encode(
      JSON.stringify({ name: 'Balken — ✓', values: [1, 2, 3] })
    );
    const output = await writePngData(pngBlob(), data);

    expect(await readPngData(output)).toEqual(data);
  });

  it('inserts the chunk before IEND without altering existing bytes', async () => {
    const input = createPngFixture();
    const output = await pngBytes(
      await writePngData(pngBlob(), new Uint8Array([9, 8, 7]))
    );
    const iend = iendOffset(input);
    const insertedLength = output.length - input.length;

    expect(output.subarray(0, iend)).toEqual(input.subarray(0, iend));
    expect(output.subarray(iend + insertedLength)).toEqual(
      input.subarray(iend)
    );
    expect(new TextDecoder().decode(output.subarray(iend + 4, iend + 8))).toBe(
      PNG_DATA_CHUNK
    );
    expect(output.subarray(0, PNG_SIGNATURE.length)).toEqual(PNG_SIGNATURE);
  });

  it('returns null when a PNG has no data chunk', async () => {
    expect(await readPngData(pngBlob())).toBeNull();
  });

  it('rejects non-PNG files', async () => {
    const blob = new Blob(['not a png'], { type: 'text/plain' });
    await expect(writePngData(blob, new Uint8Array([1]))).rejects.toThrow(
      'Not a PNG file'
    );
    await expect(readPngData(blob)).rejects.toThrow('Not a PNG file');
  });

  it('rejects a corrupted data chunk', async () => {
    const input = createPngFixture();
    const output = await pngBytes(
      await writePngData(pngBlob(), new Uint8Array([1, 2, 3]))
    );
    output[iendOffset(input) + 8] ^= 0xff;

    await expect(
      readPngData(new Blob([output], { type: 'image/png' }))
    ).rejects.toThrow('CRC mismatch');
  });
});
