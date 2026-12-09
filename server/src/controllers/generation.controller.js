const ApiError = require('../utils/ApiError');
const { ok } = require('../utils/respond');
const { openSSE, sendSSE } = require('../utils/sse');
const { getJob } = require('../utils/jobs');
const { Generation } = require('../models');
const gen = require('../services/generation.service');
const { toPublic } = require('../services/presenter');

async function start(req, res) {
  const result = await gen.startGeneration(req.user, req.body.username);
  ok(res, result, 202, 'Generation started');
}

/** SSE progress. Replays past events (late subscribers) then streams live ones. Owner (or admin) only. */
async function stream(req, res) {
  const record = await Generation.findById(req.params.jobId);
  if (!record) throw ApiError.notFound('Generation not found');
  if (String(record.userId) !== String(req.user._id) && req.user.role !== 'ADMIN') throw ApiError.forbidden();

  openSSE(res);
  const job = getJob(req.params.jobId);
  if (!job) {
    // Job finished before (or server restarted): send the stored result.
    record.steps.forEach((s) => sendSSE(res, 'step', s));
    if (record.status === 'DONE') sendSSE(res, 'complete', { portfolioId: record.portfolioId, githubCalls: record.githubCalls, cacheHits: record.cacheHits });
    else if (record.status === 'FAILED') sendSSE(res, 'error', record.error);
    return res.end();
  }
  job.events.forEach((e) => sendSSE(res, e.event, e.data));
  if (job.done) return res.end();
  const onEvent = ({ event, data }) => {
    sendSSE(res, event, data);
    if (event === 'complete' || event === 'error') {
      job.emitter.off('event', onEvent);
      res.end();
    }
  };
  job.emitter.on('event', onEvent);
  req.on('close', () => job.emitter.off('event', onEvent));
}

async function getOne(req, res) {
  const record = await Generation.findById(req.params.jobId);
  if (!record) throw ApiError.notFound('Generation not found');
  if (String(record.userId) !== String(req.user._id) && req.user.role !== 'ADMIN') throw ApiError.forbidden();
  ok(res, record);
}

/** Public, IP-limited, unsaved preview. */
async function preview(req, res) {
  const { fields, steps, stats } = await gen.previewFor(req.body.username);
  const data = toPublic({ ...fields, status: 'PREVIEW', templateId: 'bento', theme: { accent: '#4F46E5', mode: 'dark', fontPair: 'modern' }, sections: [] });
  ok(res, { portfolio: data, steps, stats });
}

module.exports = { start, stream, getOne, preview };
