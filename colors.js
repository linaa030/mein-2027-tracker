// Farbwelten zum Umschalten. Hell ist je Farbe festgelegt, Dunkel wird aus demselben Farbton abgeleitet.
// Reihenfolge: Grund, Schrift, Grau, Linie, Feld, leer, Akzent, Startseite, Kästchen, Schrift dort, Grau dort, Icons, [Farbton, Sättigung]
const L = [
  ['salbei', 'Salbei', '#f2f5ef', '#26302a', '#5c685f', '#e1e7dd', '#f0f4ed', '#e4e9e0', '#4a6b55', '#2f4237', '#4a6152', '#ffffff', '#d5e0d8', '#4a6b55', [140, 18]],
  ['salbeihell', 'Helles Salbei', '#f5f7f3', '#28312b', '#5c685f', '#e3e8e0', '#f2f5f0', '#e4e9e1', '#55725c', '#e1e9de', '#c9d6c6', '#28312b', '#526056', '#7a9580', [132, 15]],
  ['sand', 'Sand', '#f4f1ec', '#35302b', '#6d655c', '#e8e2d9', '#f6f3ee', '#e9e4db', '#7d5b45', '#4a3f37', '#665950', '#ffffff', '#e6ddd3', '#7d6a5b', [24, 20]],
  ['hafermilch', 'Hafermilch', '#faf8f4', '#33302b', '#6b665d', '#ebe7df', '#f6f3ed', '#eae5dc', '#4a443c', '#efe9df', '#ddd4c5', '#33302b', '#645e54', '#9a8c78', [36, 12]],
  ['rosenholz', 'Rosenholz', '#f8f4f3', '#3a2c2c', '#73605f', '#ece3e1', '#f7f1f0', '#ebe2e0', '#96605f', '#efe2e0', '#dfcbc8', '#3a2c2c', '#6b5857', '#a87978', [2, 20]],
  ['nebelblau', 'Nebelblau', '#eff3f7', '#243140', '#596878', '#dfe6ed', '#f0f4f8', '#e1e8ef', '#3f6284', '#2b3c4e', '#445a70', '#ffffff', '#d2dde8', '#4d6d8c', [210, 28]],
  ['himmelblau', 'Himmelblau', '#f4f7fa', '#27323d', '#5a6875', '#e2e8ee', '#f1f5f9', '#e2e9f0', '#4b6f90', '#dfe9f2', '#c6d5e3', '#27323d', '#50606f', '#7595b2', [208, 24]],
  ['flieder', 'Zartes Flieder', '#f7f5f9', '#322b3a', '#6a6175', '#e9e4ee', '#f5f2f8', '#e8e3ed', '#6f5a86', '#e8e1ef', '#d4c9df', '#322b3a', '#5f566b', '#837099', [268, 18]],
  ['weissflieder', 'Weiß mit Flieder', '#f6f6f7', '#29272d', '#65626b', '#e7e6ea', '#f4f3f6', '#e6e5ea', '#75608d', '#ffffff', '#e9e7ed', '#29272d', '#65626b', '#9583ab', [268, 9]],
  ['schwarzweiss', 'Schwarz-Weiß', '#f5f5f5', '#1f1f1f', '#636363', '#e6e6e6', '#f3f3f3', '#e6e6e6', '#1f1f1f', '#ffffff', '#e9e9e9', '#1f1f1f', '#636363', '#3a3a3a', [0, 0]],
  ['anthrazit', 'Anthrazit', '#f2f2f3', '#26282b', '#5f6368', '#e3e4e6', '#f1f2f3', '#e3e4e6', '#565c64', '#2c2f33', '#474b51', '#ffffff', '#d5d8dc', '#565c64', [215, 7]],
];
const dark = ([h, s]) => { const c = (l, k = 1) => `hsl(${h} ${Math.round(s * k)}% ${l}%)`; return { bg: c(9), card: c(14), ink: c(95, 0.8), soft: c(66, 0.7), line: c(25), fill: c(21), none: c(27), hot: c(88, 2), btn: c(38, 1.2), plum: c(14), plum2: c(28), on: '#ffffff', sub: c(84, 0.7), dot: c(38, 1.2), strip: c(9) }; };
export const COLORS = [
  { id: 'beere', name: 'Beere', light: { bg: '#ffe9ee', card: '#ffffff', ink: '#36203f', soft: '#735d7b', line: '#efe3ea', fill: '#f8f0f4', none: '#eee4ea', hot: '#c9214b', btn: '#c9214b', plum: '#3b1f4a', plum2: '#5a3a6a', on: '#ffffff', sub: '#e6d5ee', dot: '#5a3a6a', strip: '#3b1f4a' },
    dark: { bg: '#1d1024', card: '#2b1a35', ink: '#f8ecf4', soft: '#c3aecb', line: '#452f50', fill: '#3a2546', none: '#47324f', hot: '#ff7f9c', btn: '#c9214b', plum: '#3b1f4a', plum2: '#5a3a6a', on: '#ffffff', sub: '#e6d5ee', dot: '#5a3a6a', strip: '#3b1f4a' } },
  ...L.map(([id, name, bg, ink, soft, line, fill, none, acc, plum, plum2, on, sub, dot, tone]) => ({ id, name, light: { bg, card: '#ffffff', ink, soft, line, fill, none, hot: acc, btn: acc, plum, plum2, on, sub, dot, strip: on === '#ffffff' ? plum : acc }, dark: dark(tone) })),
];
export const colorOf = (id) => COLORS.find((c) => c.id === id) || COLORS.find((c) => c.id === 'hafermilch');
export const cssVars = (c) => Object.keys(c.light).map((k) => `--${k}:light-dark(${c.light[k]},${c.dark[k]})`).join(';');
