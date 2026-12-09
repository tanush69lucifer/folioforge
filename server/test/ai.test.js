const test = require('node:test');
const assert = require('node:assert/strict');
const ai = require('../src/services/ai.service');

test('local writer always returns schema-valid output (no README)', () => {
  const out = ai.localDescribe({ name: 'my-cool_app', language: 'Python', topics: ['opencv'], readmeExcerpt: '' });
  assert.ok(ai.projectSchema.safeParse(out).success);
  assert.equal(out.lowConfidence, true);
});

test('local writer uses README paragraph, strips markdown, <=220 chars', () => {
  const md = '# Title\n\n[![b](https://img.shields.io/x)](x)\n\nA realtime chat application with rooms, typing indicators and persistence built on Socket.io and MongoDB, tested with 500 concurrent users and deployed on Render with CI.';
  const out = ai.localDescribe({ name: 'chat', language: 'JavaScript', topics: [], readmeExcerpt: md });
  assert.ok(out.description.startsWith('A realtime chat'));
  assert.ok(out.description.length <= 220);
  assert.ok(out.tags.includes('MongoDB'));
  assert.ok(ai.projectSchema.safeParse(out).success);
});

test('non-English README is marked low-confidence and output stays English', () => {
  const out = ai.localDescribe({ name: 'hindi-nlp', language: 'Python', topics: ['nlp'], readmeExcerpt: 'यह परियोजना हिंदी ट्वीट्स के लिए भावना विश्लेषण मॉडल है। इसमें डेटा सफाई, प्रशिक्षण और मूल्यांकन शामिल हैं।' });
  assert.equal(out.lowConfidence, true);
  assert.match(out.description, /Hindi Nlp/);
});

test('generateContent without API keys never fails', async () => {
  const res = await ai.generateContent({ profile: { name: 'A', login: 'a', location: 'Delhi' }, languages: { Go: 10 }, projects: [{ name: 'x', language: 'Go', topics: [], readmeExcerpt: '' }] });
  assert.equal(res.provider, 'local');
  assert.ok(res.bio.length > 20);
  assert.ok(res.projects.x.description.length >= 10);
});

test('HTML/script from READMEs never reaches output', () => {
  const out = ai.localDescribe({ name: 'x', language: 'JS', topics: [], readmeExcerpt: 'Hello <script>alert(1)</script> this is a long enough description of a safe project that does things.' });
  assert.ok(!/<script|alert\(1\)/.test(out.description));
});

test('HTML entities are decoded, never shown as &nbsp;', () => {
  const out = ai.localDescribe({ name: 'x', language: 'JS', topics: [], readmeExcerpt: 'A&nbsp;tool &amp; dashboard that keeps &lt;b&gt;your&lt;/b&gt; exam sessions honest with live heuristics.' });
  assert.ok(!/&nbsp;|&amp;|<b>/.test(out.description), out.description);
  assert.match(out.description, /A tool & dashboard/);
});

test('headline never says "Jupyter Notebook developer" or "HTML developer"', () => {
  const { headline } = ai.localBio({ name: 'T', login: 't' }, { 'Jupyter Notebook': 900, HTML: 500, TypeScript: 300 }, []);
  assert.match(headline, /^Python developer/);
});
