const wall = [4, 6, 9, 12, 15, 18].map(u => `Networking Cabinet ${u}U (600x600)`);
const floor27 = ['600x800', '600x1000'].map(s => `Networking Cabinet 27U (${s})`);
const floor42 = ['600x800', '600x1000', '600x1200', '800x800', '800x1000', '800x1200'].map(s => `Networking Cabinet 42U (${s})`);
export const products = [...wall, ...floor27, ...floor42, 'Open Server Rack 42U',
  ...[20, 30, 40].map(u => `Outdoor Fiber Distribution Frame ${u}U`), 'Outdoor Battery Cabinet (800x1000x2000)',
  'MPPT Charge Controller Enclosure', 'Lithium Battery Enclosure', 'Power Inverter Enclosure', 'Power / Lighting DB', 'Cable Tray',
  'PDU', 'Fixed Tray', 'Sliding Tray', 'Cantilever Tray', 'Fan Module', 'Cable Management Panel', 'Blank Panel'];

const pics: [RegExp, string][] = [...[4, 6, 9, 12, 15, 18, 27].map((u): [RegExp, string] => [new RegExp(`^Networking Cabinet ${u}U`), `${u}u`]),
  [/^Networking Cabinet 42U/, '42u'], [/^Open Server/, 'open'], [/Fiber/, 'fdf'], [/Battery Cabinet/, 'battery'], [/^MPPT/, 'mppt'],
  [/^Lithium/, 'lithium'], [/^Power Inverter/, 'inverter'], [/DB$/, 'db'], [/^Cable Tray/, 'tray'], [/^PDU/, 'pdu'], [/^Fixed/, 'fixed'],
  [/^Sliding/, 'sliding'], [/^Cantilever/, 'cantilever'], [/^Fan/, 'fan'], [/^Cable Management/, 'cable-panel'], [/^Blank/, 'blank']];
export const image = (name: string) => { const m = pics.find(([r]) => r.test(name)); return m ? `/img/${m[1]}.jpg` : undefined; };
