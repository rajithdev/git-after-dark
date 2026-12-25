// Frames for a film of the city. Used by the CLI, the GIF button and the video recorder.
import { Surface, rgb } from './pixels.js';
import { City } from './city.js';
import { drawText, textWidth, fitText } from './font.js';
import { dateOf, lastDay } from './history.js';
import { milestoneIds } from './insights.js';

/**
 * `mode` 'evolution' grows the city from its first commit; 'loop' keeps today's city and lets the night go by.
 * Returns the frame count and a function that draws frame i.
 */
export function film(data, { mode = 'evolution', width = 480, height = 224, theme = 'twilight', hour = 0, weather = 'auto', fps = 12, seconds = 8, hold = 2, title = true, limit = 10, city = null } = {}) {
  if (data.still || data.rows.length < 2) mode = 'loop';
  const scene = city || new City(data, { theme, width, height, hour, weather, limit, milestones: milestoneIds(data), wide: false }), surface = new Surface(width, height);
  const start = data.rows[0]?.[0] ?? 0, end = lastDay(data), run = Math.round(seconds * fps), total = run + (mode === 'evolution' ? Math.round(hold * fps) : 0);
  const white = rgb('#ffffff'), ink = rgb('#0a1028'), violet = rgb('#b79aff'), dim = rgb('#3a3560');
  const x = Math.max(0, Math.round((scene.W - width) / 2));
  return {
    count: total, fps, surface, city: scene, mode,
    draw(i) {
      const k = Math.min(1, i / Math.max(1, run - 1)), day = mode === 'evolution' ? Math.round(start + (end - start) * k) : end;
      if (scene.day !== day) scene.setDay(day);
      scene.draw(surface, { x, t: i / fps + 2 });
      if (title) {
        drawText(surface, fitText(data.name, width - 110), 8, height - 15, white, { shadow: ink });
        if (mode === 'evolution') {
          const text = dateOf(day), w = textWidth(text);
          drawText(surface, text, width - w - 8, height - 15, white, { shadow: ink });
          surface.box(8, height - 5, width - 16, 1, dim); surface.box(8, height - 5, Math.round((width - 16) * k), 1, violet);
        }
      }
      return surface;
    }
  };
}
