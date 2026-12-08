import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      results.push(fullPath);
    }
  }
  return results;
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*/g, '');
}

describe('Core & Data architecture purity (Cocos Creator migration boundary)', () => {
  const forbiddenTokens = [
    /\bwindow\b/,
    /\bdocument\b/,
    /\blocalStorage\b/,
    /\bsessionStorage\b/,
    /\bHTMLCanvasElement\b/,
    /\bCanvasRenderingContext2D\b/,
    /\bAudioContext\b/,
    /\brequestAnimationFrame\b/,
  ];

  it('src/core and src/data never reference DOM or browser APIs', () => {
    const root = process.cwd();
    const files = [
      ...collectTsFiles(path.join(root, 'src', 'core')),
      ...collectTsFiles(path.join(root, 'src', 'data')),
    ];
    expect(files.length).toBeGreaterThanOrEqual(8);

    const violations: string[] = [];
    for (const file of files) {
      const code = stripComments(fs.readFileSync(file, 'utf8'));
      for (const regex of forbiddenTokens) {
        if (regex.test(code)) {
          violations.push(`${path.relative(root, file)} matched ${regex}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
