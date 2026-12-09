const test = require('node:test');
const assert = require('node:assert/strict');
const { mergeProjects, mergeField } = require('../src/services/merge.service');

const p = (repoId, o = {}) => ({ repoId, title: `repo${repoId}`, description: { value: `ai ${repoId}`, isEdited: false }, tags: ['A'], visible: true, featured: false, order: repoId ?? 99, stars: 1, ...o });

test('edited description survives sync; unedited is refreshed', () => {
  const existing = [p(1, { description: { value: 'MY WORDS', isEdited: true } }), p(2)];
  const incoming = [p(1, { description: { value: 'new ai 1', isEdited: false }, stars: 50 }), p(2, { description: { value: 'new ai 2', isEdited: false } })];
  const out = mergeProjects(existing, incoming);
  assert.equal(out[0].description.value, 'MY WORDS');
  assert.equal(out[0].stars, 50);
  assert.equal(out[1].description.value, 'new ai 2');
});

test('new repo goes to bottom hidden unless featured', () => {
  const out = mergeProjects([p(1)], [p(1), p(2), p(3, { featured: true })]);
  assert.equal(out.length, 3);
  const r2 = out.find((x) => x.repoId === 2);
  const r3 = out.find((x) => x.repoId === 3);
  assert.equal(r2.visible, false);
  assert.equal(r3.visible, true);
  assert.ok(r2.order > out[0].order);
});

test('deleted repo is marked missing, not removed; custom projects untouched', () => {
  const custom = p(null, { title: 'Custom', description: { value: 'mine', isEdited: true } });
  const out = mergeProjects([p(1), custom], []);
  assert.equal(out.length, 2);
  assert.equal(out[0].missing, true);
  assert.deepEqual(out[1], custom);
});

test('edited tags are kept', () => {
  const out = mergeProjects([p(1, { tags: ['Mine'], tagsEdited: true })], [p(1, { tags: ['AI'] })]);
  assert.deepEqual(out[0].tags, ['Mine']);
});

test('mergeField keeps edited values', () => {
  assert.equal(mergeField({ value: 'x', isEdited: true }, 'y').value, 'x');
  assert.equal(mergeField({ value: 'x', isEdited: false }, 'y').value, 'y');
});
