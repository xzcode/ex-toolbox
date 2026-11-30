import { parseSvga } from '../core/svga-format';
self.onmessage = (event: MessageEvent<Uint8Array>) => {
  try {
    const movie = parseSvga(event.data);
    self.postMessage({ movie }, { transfer: movie.images.map(image=>image.bytes.buffer as ArrayBuffer) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
