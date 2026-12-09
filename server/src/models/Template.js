const mongoose = require('mongoose');

const templateSchema = new mongoose.Schema({
  key: { type: String, unique: true, required: true },
  name: { type: String, required: true },
  description: String,
  thumbnail: String,
  isActive: { type: Boolean, default: true },
});

module.exports = mongoose.model('Template', templateSchema);
