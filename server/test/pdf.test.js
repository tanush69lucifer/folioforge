const test = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('stream');
const { buildResume } = require('../src/services/pdf.service');

test('resume is exactly one page even with lots of content', async () => {
  const long = 'Built a thing that did a lot of useful work for many people. '.repeat(4);
  const proj = (i) => ({ title: `Project ${i}`, description: long.slice(0, 200), tags: ['React', 'Node.js'], liveUrl: 'https://a.app', repoUrl: 'https://github.com/a/b' });
  const data = {
    name: 'Test User', headline: 'Developer', email: 'a@b.com', githubUrl: 'https://github.com/a', website: 'https://a.dev', location: 'Delhi', bio: long,
    languages: [{ name: 'Go' }, { name: 'Rust' }], featured: [1, 2, 3, 4, 5, 6].map(proj), otherProjects: [7, 8].map(proj),
    sections: ['EXPERIENCE', 'EDUCATION', 'ACHIEVEMENT'].map((type) => ({ type, items: Array.from({ length: 6 }, (_, i) => ({ title: `Item ${i}`, subtitle: 'Org', period: '2025', description: long })) })),
  };
  const out = new PassThrough();
  const chunks = [];
  out.on('data', (c) => chunks.push(c));
  const done = new Promise((r) => out.on('end', r));
  buildResume(data, out);
  await done;
  const pdf = Buffer.concat(chunks).toString('latin1');
  const pages = (pdf.match(/\/Type \/Page\b/g) || []).length;
  assert.equal(pages, 1);
  assert.ok(pdf.includes('/URI'), 'links are clickable');
});

test('pdfSafe removes emoji (would render as garbage) and keeps normal punctuation', () => {
  const { pdfSafe } = require('../src/services/pdf.service');
  assert.equal(pdfSafe('🔒 CLASSIFIED FILE — tanush.config.ts'), 'CLASSIFIED FILE — tanush.config.ts');
  assert.equal(pdfSafe('Café “quotes” • done…'), 'Café "quotes" • done…');
});
