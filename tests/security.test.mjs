import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

test('No dangerous DOM/eval sinks or hardcoded API secrets exist in source', () => {
  const files = [
    ...walkFiles(path.join(ROOT, 'src')),
    ...walkFiles(path.join(ROOT, 'backend')),
  ];
  const secretPatterns = [/re_[A-Za-z0-9]{20,}/, /ghp_[A-Za-z0-9]{20,}/, /sk_live_[A-Za-z0-9]{16,}/];

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(content.includes('dangerouslySetInnerHTML'), false, `Found dangerouslySetInnerHTML in ${file}`);
    assert.equal(/\beval\s*\(/.test(content), false, `Found eval() in ${file}`);
    for (const pat of secretPatterns) {
      assert.equal(pat.test(content), false, `Found secret-like token in ${file}`);
    }
  }
});

test('HTML files enforce strict CSP without unsafe-inline scripts', () => {
  for (const htmlFile of [path.join(ROOT, 'index.html'), path.join(ROOT, 'public/404.html')]) {
    const html = fs.readFileSync(htmlFile, 'utf8');
    assert.match(html, /Content-Security-Policy/);
    assert.match(html, /object-src 'none'/);
    assert.doesNotMatch(html, /script-src[^;]*'unsafe-inline'/);
  }
});

test('siteConfig points Shop, YouTube, Instagram, and TikTok to exact destinations', () => {
  const cfg = fs.readFileSync(path.join(ROOT, 'src/config/siteConfig.ts'), 'utf8');
  assert.match(cfg, /https:\/\/makinggk\.com\//);
  assert.match(cfg, /https:\/\/www\.youtube\.com\/@GhosTechRepair/);
  assert.match(cfg, /https:\/\/www\.instagram\.com\/cyb3rb3ast\//);
  assert.match(cfg, /https:\/\/www\.tiktok\.com\/@ghostechrepair/);
});
