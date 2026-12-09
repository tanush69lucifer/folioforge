/**
 * Sync merge — pure function, no I/O.
 * Rules (PS §12):
 *  - a field with isEdited = true is NEVER overwritten,
 *  - new repos go to the bottom as visible:false unless they score into the top 6,
 *  - repos deleted on GitHub are marked missing (not silently removed),
 *  - custom projects (repoId null) are untouched.
 */
function mergeProjects(existing, incoming) {
  const byRepo = new Map(incoming.map((p) => [p.repoId, p]));
  const seen = new Set();
  let maxOrder = existing.reduce((m, p) => Math.max(m, p.order ?? 0), -1);

  const merged = existing.map((old) => {
    if (old.repoId === null || old.repoId === undefined) return old; // custom project
    const fresh = byRepo.get(old.repoId);
    if (!fresh) return { ...old, missing: true };
    seen.add(old.repoId);
    return {
      ...old,
      title: old.title || fresh.title,
      stars: fresh.stars,
      language: fresh.language,
      repoUrl: fresh.repoUrl,
      liveUrl: old.liveUrl || fresh.liveUrl,
      score: fresh.score,
      missing: false,
      description: old.description?.isEdited ? old.description : { value: fresh.description.value, isEdited: false },
      tags: old.tagsEdited ? old.tags : fresh.tags,
      aiSource: old.description?.isEdited ? old.aiSource : fresh.aiSource,
      lowConfidence: old.description?.isEdited ? false : fresh.lowConfidence,
    };
  });

  for (const fresh of incoming) {
    if (seen.has(fresh.repoId)) continue;
    maxOrder += 1;
    merged.push({ ...fresh, order: maxOrder, visible: !!fresh.featured, featured: !!fresh.featured });
  }
  return merged;
}

/** Merge an editable scalar { value, isEdited }. */
const mergeField = (oldField, newValue) =>
  oldField?.isEdited ? oldField : { value: newValue ?? oldField?.value ?? '', isEdited: false };

module.exports = { mergeProjects, mergeField };
