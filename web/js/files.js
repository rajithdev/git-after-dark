// Turning a city into files. All of it happens in this tab.
import { film } from '../src/timelapse.js';
import { GifWriter, buildPalette } from '../src/gif.js';
import { Surface } from '../src/pixels.js';

export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function toCanvas(surface, canvas = document.createElement('canvas')) {
  canvas.width = surface.w; canvas.height = surface.h;
  canvas.getContext('2d').putImageData(new ImageData(surface.bytes(), surface.w, surface.h), 0, 0);
  return canvas;
}
export const toPNG = surface => new Promise((ok, fail) => toCanvas(surface).toBlob(b => b ? ok(b) : fail(Error('This browser could not write the image.')), 'image/png'));
const breathe = () => new Promise(r => setTimeout(r));

export async function toGIF(data, options, progress = () => {}) {
  const movie = film(data, { width: 480, height: 224, fps: 12, seconds: 8, hold: 2, ...options }), samples = [0, .3, .6, 1].map(k => { const s = new Surface(movie.surface.w, movie.surface.h); s.blit(movie.draw(Math.round(k * (movie.count - 1))), 0, 0); return s; });
  const gif = new GifWriter(movie.surface.w, movie.surface.h, buildPalette(samples), { scale: 2 });
  for (let i = 0; i < movie.count; i++) { gif.add(movie.draw(i), 100 / movie.fps); if (i % 4 === 0) { progress(i / movie.count); await breathe(); } }
  return new Blob([gif.finish()], { type: 'image/gif' });
}

export const videoType = () => typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream ? null : ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)) || null;
/** Recorded in real time, because that is how browsers record. */
export async function toVideo(data, options, progress = () => {}) {
  const type = videoType(), movie = film(data, { width: 480, height: 270, fps: 24, seconds: 9, hold: 2.5, ...options }), canvas = document.createElement('canvas'), low = toCanvas(movie.draw(0)), ctx = canvas.getContext('2d');
  canvas.width = 1920; canvas.height = 1080; ctx.imageSmoothingEnabled = false;
  const show = i => { toCanvas(movie.draw(i), low); ctx.drawImage(low, 0, 0, 1920, 1080); };
  show(0);
  const recorder = new MediaRecorder(canvas.captureStream(movie.fps), { mimeType: type, videoBitsPerSecond: 9e6 }), parts = [];
  recorder.ondataavailable = e => e.data.size && parts.push(e.data);
  const ended = new Promise((ok, fail) => { recorder.onstop = ok; recorder.onerror = () => fail(Error('Recording stopped early.')); });
  recorder.start(500);
  const begin = performance.now();
  for (let i = 0; i < movie.count;) { show(i); progress(i / movie.count); await new Promise(r => setTimeout(r, Math.max(1, begin + (i + 1) * 1000 / movie.fps - performance.now()))); i = Math.max(i + 1, Math.floor((performance.now() - begin) * movie.fps / 1000)); }
  show(movie.count - 1); recorder.stop(); await ended;
  return new Blob(parts, { type: type.split(';')[0] });
}
