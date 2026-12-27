// backend/models/Player.js
const mongoose = require('mongoose');

const PlayerSchema = new mongoose.Schema({
  name:        { type: String, required: true, trim: true },
  isTrainer:   { type: Boolean, default: false }, // für Konsistenz im Frontend
  isGuest:     { type: Boolean, default: false },
  note:        { type: String, default: "" },
  memberSince: { type: String, default: "" },
  inactive:    { type: Boolean, default: false },
  photo:       { type: String, default: '', maxlength: 180000, validate: require('../hallUtils').validPhoto }
});

module.exports = mongoose.model('Player', PlayerSchema);

