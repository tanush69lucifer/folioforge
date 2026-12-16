const mongoose = require('mongoose');

const editable = { value: { type: String, default: '' }, isEdited: { type: Boolean, default: false } };

const projectSchema = new mongoose.Schema({
  repoId: { type: Number, default: null }, // null => custom project
  title: { type: String, required: true, maxlength: 100 },
  description: editable,
  tags: [String],
  tagsEdited: { type: Boolean, default: false },
  liveUrl: { type: String, default: '' },
  repoUrl: { type: String, default: '' },
  image: { type: String, default: '' },
  language: { type: String, default: '' },
  stars: { type: Number, default: 0 },
  visible: { type: Boolean, default: true },
  featured: { type: Boolean, default: false },
  order: { type: Number, default: 0 },
  score: { type: Number, default: 0 },
  aiSource: { type: String, default: 'github' }, // gemini | groq | local | github | manual
  lowConfidence: { type: Boolean, default: false },
  missing: { type: Boolean, default: false }, // repo deleted on GitHub since last sync
});

const sectionSchema = new mongoose.Schema({
  type: { type: String, enum: ['EXPERIENCE', 'EDUCATION', 'ACHIEVEMENT', 'SKILLS', 'LINKS'], required: true },
  title: { type: String, default: '' },
  items: [
    {
      _id: false,
      title: { type: String, default: '' },
      subtitle: { type: String, default: '' },
      period: { type: String, default: '' },
      description: { type: String, default: '' },
      url: { type: String, default: '' },
    },
  ],
});

// Private repos the creator chose to show (opt-in). Metadata only: no code, no token, no link.
const privateRepoSchema = new mongoose.Schema({
  repoId: { type: Number, required: true },
  name: { type: String, required: true, maxlength: 100 },
  owner: { type: String, default: '' },
  description: { type: String, default: '', maxlength: 300 },
  language: { type: String, default: '' },
  stars: { type: Number, default: 0 },
  updatedAt: Date,
}, { _id: false });

const portfolioSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    githubUsername: { type: String, lowercase: true, index: true },
    slug: { type: String, unique: true, sparse: true, lowercase: true, match: /^[a-z0-9-]{3,30}$/ },
    status: {
      type: String,
      enum: ['DRAFT', 'GENERATING', 'READY', 'FAILED', 'PUBLISHED', 'TAKEN_DOWN'],
      default: 'DRAFT',
      index: true,
    },
    failureReason: String,
    takedownReason: String,
    name: editable,
    headline: editable,
    bio: editable,
    avatarUrl: String,
    location: String,
    email: String,
    github: {
      profile: { type: Object, default: {} },
      languages: { type: Object, default: {} },
      contributions: { type: Object, default: null },
    },
    projects: [projectSchema],
    privateRepos: { type: [privateRepoSchema], default: [] },
    privateStats: {
      enabled: { type: Boolean, default: false },
      login: { type: String, lowercase: true, default: '' }, // GitHub account that approved access (must equal githubUsername)
      totalPrivate: { type: Number, default: 0 }, // private repos the user shared with the app
      contributions: { type: Number, default: null }, // private contributions, last year (null = unknown)
      connectedAt: Date,
    },
    sections: [sectionSchema],
    templateId: { type: String, default: 'minimal' },
    theme: {
      accent: { type: String, default: '#4F46E5' },
      mode: { type: String, enum: ['light', 'dark'], default: 'dark' },
      fontPair: { type: String, enum: ['modern', 'classic', 'mono'], default: 'modern' },
    },
    aiPending: { type: Boolean, default: false },
    snapshotId: { type: mongoose.Schema.Types.ObjectId, ref: 'Snapshot' },
    lastSyncedAt: Date,
    syncLock: { type: Boolean, default: false },
    publishedAt: Date,
  },
  { timestamps: true, minimize: false }
);

// Any write to a portfolio clears the public response cache, so visitors never see stale data.
const publicCache = require('../utils/publicCache');
portfolioSchema.post('save', () => publicCache.clear());
for (const op of ['findOneAndUpdate', 'updateOne', 'updateMany', 'deleteOne', 'deleteMany', 'findOneAndDelete']) {
  portfolioSchema.post(op, () => publicCache.clear());
}

module.exports = mongoose.model('Portfolio', portfolioSchema);
