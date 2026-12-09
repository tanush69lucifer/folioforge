const mongoose = require('mongoose');

const apiQuotaSchema = new mongoose.Schema({
  tokenType: { type: String, enum: ['APP', 'USER', 'NONE'], required: true },
  remaining: Number,
  limit: Number,
  resetAt: Date,
  sampledAt: { type: Date, default: Date.now },
});

apiQuotaSchema.index({ sampledAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });

module.exports = mongoose.model('ApiQuota', apiQuotaSchema);
