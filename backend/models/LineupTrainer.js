const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  name: { type: String, required: true, maxlength: 50 },
  digest: { type: String, required: true, select: false },
  enabled: { type: Boolean, default: true },
  updatedAt: { type: Date, default: Date.now }
});
module.exports = mongoose.model('LineupTrainer', schema);
