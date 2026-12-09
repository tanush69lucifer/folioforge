const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema({
  portfolioId: { type: mongoose.Schema.Types.ObjectId, ref: 'Portfolio', required: true, index: true },
  type: { type: String, enum: ['VIEW', 'RESUME_DOWNLOAD', 'PROJECT_CLICK'], required: true },
  projectId: { type: String, default: null },
  referrer: { type: String, default: 'direct' },
  visitorHash: { type: String, required: true }, // sha256(ip+ua+date+salt) — raw IP never stored
  day: { type: String, required: true }, // YYYY-MM-DD for dedupe + charts
  at: { type: Date, default: Date.now },
});

eventSchema.index({ at: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 180 }); // TTL 180 days
eventSchema.index({ portfolioId: 1, type: 1, visitorHash: 1, day: 1 });

module.exports = mongoose.model('Event', eventSchema);
