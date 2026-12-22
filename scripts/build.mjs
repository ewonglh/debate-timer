/**
 * Zero-dependency build script for Debate Timer.
 * Outputs:
 *   - dist/dialogic/ (same app with Dialogic Kid Mode as the default theme)
 *   - dist/public/index.html + styles.css + app.bundle.js (for Cloudflare Worker Assets)
 *   - dist/debate-timer.html + dist/public/debate-timer.html (self-contained single-file offline HTML)
 * Also runs syntax and self-containment assertions on the build artifacts.
 */

import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const DIST_PUBLIC = path.join(DIST, 'public');
const DIST_DIALOGIC = path.join(DIST, 'dialogic');
const FONTS = path.join(SRC, 'fonts');

const MODULE_ORDER = [
  'presets.js',
  'round-stepper.js',
  'timer-engine.js',
  'crossfire-engine.js',
  'audio.js',
  'app.js'
];

function stripModuleSyntax(source, filename) {
  const withoutImports = source.replace(
    /^\s*import\s+(?:[\s\S]*?\s+from\s+)?['"]\.\/[^'"]+['"]\s*;?\s*$/gm,
    ''
  );
  const withoutNamedExports = withoutImports.replace(
    /^\s*export\s*\{[^}]*\}\s*;?\s*$/gm,
    ''
  );
  const withoutExports = withoutNamedExports.replace(
    /^(\s*)export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/gm,
    '$1'
  );
  return `// --- ${filename} ---\n${withoutExports.trim()}\n`;
}

// Hosts may cache assets for a long time, so their links change whenever the content does.
function versioned(file, content) {
  return `./${file}?v=${createHash('sha256').update(content).digest('hex').slice(0, 10)}`;
}

function withDefaultTheme(html, theme) {
  const pattern = /(<meta name="debate-timer-theme" content=")[^"]*(">)/;
  if (!pattern.test(html)) throw new Error('Missing debate-timer-theme meta tag.');
  return html.replace(pattern, `$1${theme}$2`);
}

async function inlineFonts(css) {
  const names = [...css.matchAll(/url\("\.\/fonts\/([a-z-]+\.woff2)"\)/g)].map((m) => m[1]);
  for (const name of names) {
    const data = await readFile(path.join(FONTS, name), 'base64');
    css = css.replace(`url("./fonts/${name}")`, () => `url("data:font/woff2;base64,${data}")`);
  }
  return css;
}

export async function build() {
  await mkdir(DIST_DIALOGIC, { recursive: true });
  await mkdir(DIST_PUBLIC, { recursive: true });

  const [htmlTemplate, cssSource, ...moduleSources] = await Promise.all([
    readFile(path.join(SRC, 'index.html'), 'utf8'),
    readFile(path.join(SRC, 'styles.css'), 'utf8'),
    ...MODULE_ORDER.map((name) => readFile(path.join(SRC, name), 'utf8'))
  ]);

  const bundledParts = moduleSources.map((src, i) => stripModuleSyntax(src, MODULE_ORDER[i]));
  const bundleJs = `(() => {\n'use strict';\n${bundledParts.join('\n')}\n})();\n`;

  const hostedHtml = htmlTemplate
    .replace(
      /<!-- BUILD:CSS -->[\s\S]*?<!-- \/BUILD:CSS -->/,
      () => `<link rel="stylesheet" href="${versioned('styles.css', cssSource)}">`
    )
    .replace(
      /<!-- BUILD:JS -->[\s\S]*?<!-- \/BUILD:JS -->/,
      () => `<script src="${versioned('app.bundle.js', bundleJs)}" defer></script>`
    );

  await Promise.all([
    cp(FONTS, path.join(DIST_PUBLIC, 'fonts'), { recursive: true }),
    writeFile(path.join(DIST_PUBLIC, 'styles.css'), cssSource, 'utf8'),
    writeFile(path.join(DIST_PUBLIC, 'app.bundle.js'), bundleJs, 'utf8'),
    writeFile(path.join(DIST_PUBLIC, 'index.html'), hostedHtml, 'utf8')
  ]);

  execFileSync(process.execPath, ['--check', path.join(DIST_PUBLIC, 'app.bundle.js')], {
    stdio: 'pipe'
  });

  const safeInlineJs = bundleJs.replace(/<\/script>/gi, '<\\/script>');
  const safeInlineCss = (await inlineFonts(cssSource)).replace(/<\/style>/gi, '<\\/style>');

  const singleFileHtml = htmlTemplate
    .replace(
      /<!-- BUILD:CSS -->[\s\S]*?<!-- \/BUILD:CSS -->/,
      () => `<style>\n${safeInlineCss}\n</style>`
    )
    .replace(
      /<!-- BUILD:JS -->[\s\S]*?<!-- \/BUILD:JS -->/,
      () => `<script>\n${safeInlineJs}\n</script>`
    );

  const violations = [];
  if (/<link\b[^>]*rel=["']stylesheet["']/i.test(singleFileHtml)) {
    violations.push('External stylesheet <link> found in single-file HTML.');
  }
  if (/<script\b[^>]*\bsrc=/i.test(singleFileHtml)) {
    violations.push('External <script src=...> found in single-file HTML.');
  }
  if (/https?:\/\//i.test(singleFileHtml)) {
    violations.push('External http(s) URL found in single-file HTML.');
  }
  if (!singleFileHtml.includes('id="baked-config"')) {
    violations.push('Missing baked-config script tag in single-file HTML.');
  }
  if (violations.length > 0) {
    throw new Error(`Self-containment check failed:\n- ${violations.join('\n- ')}`);
  }

  const singleFilePath = path.join(DIST, 'debate-timer.html');
  const publicOfflinePath = path.join(DIST_PUBLIC, 'debate-timer.html');

  await Promise.all([
    writeFile(singleFilePath, singleFileHtml, 'utf8'),
    writeFile(publicOfflinePath, singleFileHtml, 'utf8')
  ]);

  await cp(DIST_PUBLIC, DIST_DIALOGIC, { recursive: true });
  await Promise.all([
    writeFile(path.join(DIST_DIALOGIC, 'index.html'), withDefaultTheme(hostedHtml, 'dialogic-kid'), 'utf8'),
    writeFile(path.join(DIST_DIALOGIC, 'debate-timer.html'), withDefaultTheme(singleFileHtml, 'dialogic-kid'), 'utf8')
  ]);

  const byteSize = Buffer.byteLength(singleFileHtml, 'utf8');
  return {
    singleFilePath,
    publicOfflinePath,
    byteSize,
    kbSize: (byteSize / 1024).toFixed(1)
  };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const result = await build();
  console.log(
    `Build OK: dist/public/ + dist/dialogic/ + dist/debate-timer.html (${result.byteSize} bytes / ${result.kbSize} KB, self-contained)`
  );
}
