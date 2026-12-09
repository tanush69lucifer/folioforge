const mongoose = require('mongoose');

const generationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    username: { type: String, lowercase: true },
    kind: { type: String, enum: ['GENERATE', 'SYNC', 'PREVIEW'], default: 'GENERATE' },
    status: { type: String, enum: ['RUNNING', 'DONE', 'FAILED'], default: 'RUNNING', index: true },
    steps: [
      {
        _id: false,
        step: String,
        status: String,
        ms: Number,
        count: Number,
        error: String,
        at: { type: Date, default: Date.now },
      },
    ],
    githubCalls: { type: Number, default: 0 },
    cacheHits: { type: Number, default: 0 },
    aiTokens: { type: Number, default: 0 },
    aiProvider: String,
    error: { code: String, message: String },
    portfolioId: { type: mongoose.Schema.Types.ObjectId, ref: 'Portfolio' },
    startedAt: { type: Date, default: Date.now },
    finishedAt: Date,
  },
  { timestamps: true }
);

module.exports = mongoose.model('Generation', generationSchema);
