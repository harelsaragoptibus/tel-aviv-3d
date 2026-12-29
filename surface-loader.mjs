import { fillSurface } from './surface-edge.mjs?v=141';

// The square class map is followed by a smaller bearing field, padded
// to the same width. Preserve those rows verbatim through downsampling.
export function unpackSurface(data, n, stride, mobile) {
  const px = mobile ? 1 : stride / n;
  const width = n * px, a = n / 8;
  const c = new Uint8Array(n * n);
  const fine = new Uint8Array(width * (width + a));
  fillSurface(data, c, fine, n, stride, width);
  for (let y = 0; y < a; y++) {
    const row = (stride + y) * stride * 4;
    for (let x = 0; x < a; x++)
      fine[(width + y) * width + x] = Math.round(data[row + x * 4] / 4);
  }
  return { c, fine, px };
}

export async function decodeSurface({blob, n, mobile}, canvas) {
  const im = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const { width, height } = im;
  let cv;
  try {
    if ((width !== n && width !== 2 * n) || height < width + n / 8)
      throw Error('Unexpected ground tile shape');
    cv = canvas(width, height);
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(im, 0, 0);
    const {data} = ctx.getImageData(0, 0, width, height);
    return unpackSurface(data, n, width, mobile);
  } finally {
    im.close();
    if (cv) cv.width = cv.height = 0;
  }
}

function local(data) {
  return decodeSurface(data, (width, height) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  });
}
function start() {
  if (typeof OffscreenCanvas === 'undefined' || typeof Worker === 'undefined') return null;
  return new Worker(new URL('./surface-worker.mjs?v=141', import.meta.url), { type: 'module' });
}

// Keep only one expanded RGBA image at a time. Fetches can finish out of
// order. Queue compressed blobs and transfer the resulting arrays without
// copying. The page can always decode the original blob if workers fail.
export function surfaceLoader(n, mobile, spawn = start, fallback = local) {
  let worker, tail = Promise.resolve();
  async function run(input) {
    let timer;
    try {
      if (worker === undefined) worker = spawn();
      if (worker) {
        return await new Promise((resolve, reject) => {
          timer = setTimeout(() => reject(Error('Surface worker timed out')), 15000);
          worker.onerror = e => {
            e.preventDefault();
            reject(Error(e.message || 'Unable to load surface worker'));
          };
          worker.onmessageerror = () => reject(Error('Invalid surface response'));
          worker.onmessage = ({data}) => data.error ? reject(Error(data.error)) : resolve(data);
          worker.postMessage(input);
        });
      }
    } catch {
      worker?.terminate();
      worker = null;
    } finally {
      clearTimeout(timer);
      if (worker) worker.onmessage = worker.onerror = worker.onmessageerror = null;
    }
    return fallback(input);
  }
  return blob => {
    const attempt = () => run({blob, n, mobile});
    tail = tail.then(attempt, attempt);
    return tail;
  };
}
