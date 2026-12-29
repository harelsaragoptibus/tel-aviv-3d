import { decodeSurface } from './surface-loader.mjs?v=143';

self.onmessage = async ({data}) => {
  try {
    const tile = await decodeSurface(data, (w, h) => new OffscreenCanvas(w, h));
    self.postMessage(tile, [tile.c.buffer, tile.fine.buffer]);
  } catch (e) {
    self.postMessage({error: String(e)});
  }
};
