const mongoose = require('mongoose');
const { Schema } = mongoose;
const schema = new Schema({
  showId: { type: String, required: true, index: true }, playerId: { type: String, required: true },
  tokenHash: { type: String, required: true, unique: true }, loggedInAt: { type: Date, required: true },
  playerName: { type: String, default: '', maxlength: 100 },
  trainer: { type: Boolean, default: false }, trainerName: { type: String, default: '', maxlength: 50 },
  answers: { type: [Number], default: [] }, answeredAt: { type: [Date], default: [] },
  teamsShownAt: Date, revealedAt: Date, expiresAt: { type: Date, required: true, expires: 0 }
});
module.exports = mongoose.model('LineupAttempt', schema);
