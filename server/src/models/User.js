const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, select: false, default: null }, // null for OAuth-only
    githubId: { type: String, unique: true, sparse: true },
    githubUsername: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    githubToken: { type: String, select: false, default: null }, // AES-256-GCM encrypted
    role: { type: String, enum: ['ADMIN', 'CREATOR'], default: 'CREATOR' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    githubUsername: this.githubUsername || null,
    role: this.role,
    isActive: this.isActive,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
