import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const webDistDir = path.join(rootDir, 'apps', 'web', 'dist');

const FORBIDDEN_ENV_KEYS = [
  'LIVEKIT_API_SECRET',
  'JWT_ACCESS_SECRET',
  'SESSION_SECRET',
  'MONGODB_URI',
  'EMAIL_PROVIDER_API_KEY',
];

function collectFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(fullPath));
    } else if (entry.isFile() && /\.(js|mjs|html|css|json|map)$/i.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

function loadEnvValues() {
  const values = [];
  const envPaths = [
    path.join(rootDir, '.env'),
    path.join(rootDir, 'apps', 'api', '.env'),
    path.join(rootDir, 'apps', 'web', '.env'),
  ];
  for (const envPath of envPaths) {
    if (!fs.existsSync(envPath)) continue;
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
      if (FORBIDDEN_ENV_KEYS.includes(key) && val && !val.startsWith('replace_with_') && val.length >= 8) {
        values.push({ key, val });
      }
    }
  }
  return values;
}

if (!fs.existsSync(webDistDir)) {
  console.error(`[check-secrets] Frontend build output not found at ${webDistDir}. Run pnpm build first.`);
  process.exit(1);
}

const files = collectFiles(webDistDir);
const secretValues = loadEnvValues();
const findings = [];

for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  for (const key of FORBIDDEN_ENV_KEYS) {
    if (content.includes(key)) {
      findings.push({ file: path.relative(rootDir, file), reason: `Contains forbidden key name "${key}"` });
    }
  }
  for (const { key, val } of secretValues) {
    if (content.includes(val)) {
      findings.push({ file: path.relative(rootDir, file), reason: `Contains literal secret value from ${key}` });
    }
  }
}

if (findings.length > 0) {
  console.error('[check-secrets] SECURITY FAILURE: Secret material detected in frontend build:');
  for (const f of findings) {
    console.error(`  - ${f.file}: ${f.reason}`);
  }
  process.exit(1);
}

console.log(`[check-secrets] Passed: scanned ${files.length} built frontend files, zero secrets found.`);
