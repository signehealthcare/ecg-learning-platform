/**
 * Decoder for WaveMentor compact ECG files (.bin, "WMC1").
 * Layout: "WMC1" | leads u8 | fs u16le | samples u16le | step u8 (µV per unit),
 * then each lead in turn as zigzag varint deltas. Values come back in microvolts.
 */
export const WMC_LEADS = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];

export interface WmcRecord { fs: number; leads: string[]; uV: number[][] }

export function decodeWmc(buf: ArrayBuffer | Uint8Array): WmcRecord {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (b[0] !== 0x57 || b[1] !== 0x4d || b[2] !== 0x43 || b[3] !== 0x31) throw new Error('Not a WMC1 file');
  const nLeads = b[4];
  const fs = b[5] | (b[6] << 8);
  const n = b[7] | (b[8] << 8);
  const step = b[9];
  let p = 10;
  const uV: number[][] = [];
  for (let l = 0; l < nLeads; l++) {
    const out = new Array<number>(n);
    let prev = 0;
    for (let i = 0; i < n; i++) {
      let v = 0, shift = 0, byte: number;
      do { byte = b[p++]; v += (byte & 0x7f) * 2 ** shift; shift += 7; } while (byte & 0x80);
      const d = v % 2 ? -(v + 1) / 2 : v / 2;
      prev += d;
      out[i] = prev * step;
    }
    uV.push(out);
  }
  if (p !== b.length) throw new Error('WMC1 file has trailing bytes');
  return { fs, leads: WMC_LEADS.slice(0, nLeads), uV };
}
