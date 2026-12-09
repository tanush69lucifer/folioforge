/**
 * In-process job registry for live progress (SSE).
 * Each job keeps an event log so a client that connects late still receives every step (replay), then live events.
 */
const { EventEmitter } = require('events');

const jobs = new Map();

function createJob(id, ownerId) {
  const job = { id: String(id), ownerId: ownerId ? String(ownerId) : null, events: [], done: false, emitter: new EventEmitter() };
  job.emitter.setMaxListeners(50);
  jobs.set(job.id, job);
  setTimeout(() => jobs.delete(job.id), 30 * 60 * 1000).unref(); // GC after 30 min
  return job;
}

function emit(job, event, data) {
  job.events.push({ event, data });
  if (event === 'complete' || event === 'error') job.done = true;
  job.emitter.emit('event', { event, data });
}

const getJob = (id) => jobs.get(String(id));

module.exports = { createJob, emit, getJob };
