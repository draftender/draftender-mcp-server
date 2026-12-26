import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let cached;

/** Package name and version, read once from package.json. */
export function getPackageInfo() {
  if (!cached) {
    const pkg = JSON.parse(readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
    cached = { name: pkg.name, version: pkg.version };
  }
  return cached;
}
