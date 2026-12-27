import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');

function walkFiles(dir, extRe) {
  let files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files = files.concat(walkFiles(full, extRe));
    } else if (entry.isFile() && extRe.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

const cssFiles = walkFiles(SRC_DIR, /\.css$/);
const tsFiles = walkFiles(SRC_DIR, /\.(ts|tsx)$/);
const definedVars = new Set();

for (const file of cssFiles) {
  const content = fs.readFileSync(file, 'utf8');
  for (const match of content.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)) {
    definedVars.add(match[1]);
  }
}

for (const file of tsFiles) {
  const content = fs.readFileSync(file, 'utf8');
  for (const match of content.matchAll(/['"`](--[a-zA-Z0-9_-]+)['"`]\s*:/g)) {
    definedVars.add(match[1]);
  }
}

const undefinedRefs = [];
const hardcodedColors = [];
const COLOR_LITERAL_RE = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\s*\(/g;
for (const file of cssFiles) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const isTokenFile = rel === 'src/styles/tokens.css';
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split(/\r?\n/);
  lines.forEach((line, idx) => {
    for (const match of line.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)/g)) {
      const varName = match[1];
      if (!definedVars.has(varName)) {
        undefinedRefs.push({ file: rel, line: idx + 1, varName });
      }
    }
    if (!isTokenFile) {
      const withoutDataUri = line.replace(/url\(["']?data:[^)"']+["']?\)/g, '');
      const colorMatches = withoutDataUri.match(COLOR_LITERAL_RE);
      if (colorMatches) {
        hardcodedColors.push({ file: rel, line: idx + 1, matches: colorMatches.join(', ') });
      }
    }
  });
}

console.log(`[CSS Token Check] Scanned ${cssFiles.length} CSS files (${definedVars.size} defined variables).`);
if (undefinedRefs.length > 0) {
  console.error(`[CSS Token Check FAILED] Found ${undefinedRefs.length} undefined CSS variable reference(s):`);
  for (const ref of undefinedRefs) {
    console.error(`  - ${ref.file}:${ref.line} -> ${ref.varName}`);
  }
  process.exit(1);
}
if (hardcodedColors.length > 0) {
  console.error(`[CSS Token Check FAILED] Found ${hardcodedColors.length} line(s) with hardcoded colors outside src/styles/tokens.css:`);
  for (const hit of hardcodedColors) {
    console.error(`  - ${hit.file}:${hit.line} -> ${hit.matches}`);
  }
  process.exit(1);
}
console.log('[CSS Token Check PASSED] All var(--*) references resolve and no hardcoded color literals exist outside tokens.css.');
