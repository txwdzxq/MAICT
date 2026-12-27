import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../package.json', import.meta.url);
const pkg = JSON.parse(readFileSync(file, 'utf8'));

const match = /^(\d+)\.(\d+)\.(\d+)(.*)$/.exec(pkg.version);
if (!match) {
  throw new Error(`无法识别的版本号: ${pkg.version}`);
}

const [, major, minor, patch, rest] = match;
pkg.version = `${major}.${minor}.${Number(patch) + 1}${rest}`;

writeFileSync(file, `${JSON.stringify(pkg, null, 2)}\n`);
console.log(`version: ${match[0]} -> ${pkg.version}`);
