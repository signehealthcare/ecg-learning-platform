// Dev helper: render a 12-lead from a spec to an SVG file for visual checking.
import { writeFileSync } from 'node:fs';
import { EcgModel } from '../src/ecg/model';
import type { RhythmId } from '../src/ecg/rhythms';
import { LEADS } from '../src/ecg/types';

const [, , rhythm = 'nsr', morphJson = '{}', out = 'out.svg'] = process.argv;
const model = new EcgModel({ rhythm: rhythm as RhythmId, morph: JSON.parse(morphJson) });
const pxs = 100, pmv = 40; // 25mm/s at 4px/mm, 10mm/mV
const W = 1000, rowH = 140;
let paths = '';
const layout = [['I', 'aVR', 'V1', 'V4'], ['II', 'aVL', 'V2', 'V5'], ['III', 'aVF', 'V3', 'V6']];
layout.forEach((row, r) => row.forEach((lead, c) => {
  const t0 = c * 2.5, t1 = t0 + 2.5;
  const s = model.sample(lead as any, t0, t1, 500, LEADS.indexOf(lead as any));
  const y0 = r * rowH + 70;
  let d = '';
  s.forEach((v, i) => { d += (i ? 'L' : 'M') + (t0 * pxs + i / 5).toFixed(1) + ',' + (y0 - v * pmv).toFixed(1); });
  paths += `<path d="${d}" fill="none" stroke="#000" stroke-width="1.2"/><text x="${t0 * pxs + 4}" y="${y0 - 40}" font-size="12">${lead}</text>`;
}));
const s = model.sample('II', 0, 10);
let d = '';
s.forEach((v, i) => { d += (i ? 'L' : 'M') + (i / 5).toFixed(1) + ',' + (3 * rowH + 70 - v * pmv).toFixed(1); });
paths += `<path d="${d}" fill="none" stroke="#000" stroke-width="1.2"/>`;
const grid = `<defs><pattern id="s" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M4 0V4H0" fill="none" stroke="#f4c5c5" stroke-width=".4"/></pattern><pattern id="b" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="url(#s)"/><path d="M20 0V20H0" fill="none" stroke="#e58f8f" stroke-width=".8"/></pattern></defs><rect width="100%" height="100%" fill="#fff"/><rect width="100%" height="100%" fill="url(#b)"/>`;
writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${4 * rowH + 20}">${grid}${paths}</svg>`);
console.log('wrote', out);
