// Runs after `astro build`, before a deploy. Two jobs:
// 1. Deletes files in dist/_astro/ that no page, stylesheet or script refers to.
//    Astro copies some full-size source PNGs next to the WebP files it makes from
//    them; the pages only use the WebP files, so the PNGs would be uploaded for
//    nothing (about 8 MB on 2026-11-18).
// 2. Strips HTML comments (code notes) from the built pages. The source keeps them.
import { readdirSync, readFileSync, writeFileSync, statSync, unlinkSync } from 'node:fs';
import { join, basename, relative } from 'node:path';

const DIST = new URL('../dist/', import.meta.url).pathname;
const walk = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

const TEXT = /\.(html|css|js|mjs|xml|txt|json|webmanifest|svg)$|\/_headers$|\/_redirects$/;
let removed = 0;
let bytes = 0;
// repeat until nothing changes, in case a removed file was the only one naming another
for (let changed = true; changed; ) {
  changed = false;
  const files = walk(DIST);
  const corpus = files.filter((f) => TEXT.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
  for (const f of files) {
    if (!f.startsWith(join(DIST, '_astro/'))) continue;
    if (corpus.includes(basename(f))) continue;
    bytes += statSync(f).size;
    unlinkSync(f);
    removed++;
    changed = true;
    console.log('  removed', relative(DIST, f));
  }
}

let comments = 0;
for (const f of walk(DIST).filter((f) => f.endsWith('.html'))) {
  const html = readFileSync(f, 'utf8');
  // leave <script> and <style> bodies alone; drop comments everywhere else
  const out = html
    .split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>)/i)
    .map((part, i) =>
      i % 2 ? part : part.replace(/<!--(?!\[if)[\s\S]*?-->/g, () => (comments++, '')),
    )
    .join('');
  if (out !== html) writeFileSync(f, out);
}

console.log(
  `prune-dist: removed ${removed} unused files (${(bytes / 1048576).toFixed(1)} MB), stripped ${comments} HTML comments`,
);
