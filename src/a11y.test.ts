import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync('App.tsx', 'utf8');
const sources = ['App.tsx', 'src/legal.ts', 'src/workspace.ts', 'src/lapAnalysis.ts', 'src/domain.ts', 'src/units.ts', 'src/persistence.ts']
  .map(path => readFileSync(path, 'utf8')).join('\n');

for (const name of ['FORGE', 'DRIVE', 'PRIME']) {
  assert.equal(new RegExp(`\\b${name}\\b`, 'i').test(sources), false, `prohibited product name ${name}`);
}
for (const banned of ['gold', 'champagne', 'bronze', 'copper', 'rose-gold', '#FFD700', '#C9A227']) {
  assert.equal(app.toLowerCase().includes(banned.toLowerCase()), false, banned);
}

function channel(value: number): number {
  const scaled = value / 255;
  return scaled <= 0.04045 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}
function luminance(hex: string): number {
  const raw = hex.replace('#', '');
  const red = parseInt(raw.slice(0, 2), 16);
  const green = parseInt(raw.slice(2, 4), 16);
  const blue = parseInt(raw.slice(4, 6), 16);
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
}
function contrast(foreground: string, background: string): number {
  const lighter = Math.max(luminance(foreground), luminance(background));
  const darker = Math.min(luminance(foreground), luminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}
function hue(hex: string): number {
  const raw = hex.replace('#', '');
  const red = parseInt(raw.slice(0, 2), 16) / 255;
  const green = parseInt(raw.slice(2, 4), 16) / 255;
  const blue = parseInt(raw.slice(4, 6), 16) / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  if (delta === 0) return 0;
  const sector = max === red ? ((green - blue) / delta) % 6 : max === green ? (blue - red) / delta + 2 : (red - green) / delta + 4;
  return (sector * 60 + 360) % 360;
}

const textPairs: [string, string, string][] = [
  ['#F4F6F8', '#080A0D', 'white on obsidian'],
  ['#F4F6F8', '#11161C', 'white on graphite'],
  ['#A8B3BD', '#080A0D', 'muted on obsidian'],
  ['#A8B3BD', '#11161C', 'muted on panel'],
  ['#B7C2CC', '#161B20', 'titanium on notice'],
  ['#080A0D', '#C5CED6', 'obsidian on silver control'],
  ['#F4F6F8', '#241416', 'white on danger'],
  ['#6FCB9F', '#14211B', 'green on selected part'],
];
for (const [foreground, background, label] of textPairs) {
  const ratio = contrast(foreground, background);
  assert.ok(ratio >= 4.5, `${label} contrast ${ratio.toFixed(2)} is below 4.5:1`);
}
const orange = '#F07840';
assert.ok(hue(orange) >= 12 && hue(orange) <= 28, 'warning orange left the orange hue');
assert.equal(app.includes('borderLeftColor: palette.orange'), true);
assert.equal(app.includes('color: palette.orange'), false);

const pressables = app.split('<Pressable').slice(1);
assert.ok(pressables.length >= 8);
for (const block of pressables) assert.match(block.slice(0, 500), /accessibilityRole=/);
for (const token of ['button:', 'chip:', 'tuneTab:', 'input:', 'compareSelect:', 'upgradeOption:', 'manualValueInput:', 'navItem:']) {
  const marker = `${token} {`;
  const at = app.indexOf(marker);
  assert.ok(at >= 0, `missing style ${token}`);
  const slice = app.slice(at, at + 220);
  assert.match(slice, /minHeight: (?:4[4-9]|[5-9]\d)/, `${token} touch target`);
}

console.log('accessibility checks passed');
