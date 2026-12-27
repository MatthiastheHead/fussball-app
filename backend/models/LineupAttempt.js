const mongoose = require('mongoose');
const { Schema } = mongoose;
const schema = new Schema({
  showId: { type: String, required: true, index: true }, playerId: { type: String, required: true },
  tokenHash: { type: String, required: true, unique: true }, loggedInAt: { type: Date, required: true },
  answers: { type: [Number], default: [] }, answeredAt: { type: [Date], default: [] },
  revealedAt: Date, expiresAt: { type: Date, required: true, expires: 0 }
});
module.exports = mongoose.model('LineupAttempt', schema);
