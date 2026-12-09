const mongoose = require('mongoose');

/** Raw GitHub data at a point in time. Expires via TTL index on expiresAt. */
const repoSchema = new mongoose.Schema(
  {
    id: Number,
    name: String,
    fullName: String,
    description: String,
    homepage: String,
    htmlUrl: String,
    stars: Number,
    forks: Number,
    language: String,
    topics: [String],
    isFork: Boolean,
    archived: Boolean,
    size: Number,
    pushedAt: Date,
    readmeExcerpt: String,
    etag: String,
  },
  { _id: false }
);

const snapshotSchema = new mongoose.Schema(
  {
    githubUsername: { type: String, required: true, lowercase: true, index: true },
    profile: {
      login: String,
      name: String,
      bio: String,
      avatarUrl: String,
      location: String,
      blog: String,
      company: String,
      twitter: String,
      htmlUrl: String,
      followers: Number,
      publicRepos: Number,
    },
    repos: [repoSchema],
    languages: { type: Object, default: {} },
    contributions: { type: Object, default: null }, // { total, weeks:[{days:[{date,count}]}] }
    etags: { type: Object, default: {} },
    fetchedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
  },
  { minimize: false }
);

snapshotSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('Snapshot', snapshotSchema);
