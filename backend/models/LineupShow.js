const mongoose = require('mongoose');
const { Schema } = mongoose;
const question = new Schema({ prompt: String, options: [String], correct: Number, explanation: String, topic: String }, { _id: false });
const player = new Schema({ id: String, name: String, digest: String }, { _id: false });
const spot = new Schema({ name: String, role: String, position: String, x: Number, y: Number, number: String, captain: Boolean }, { _id: false });
const team = new Schema({ formation: String, fieldPlayers: Number, lineup: [spot] }, { _id: false });
const schema = new Schema({
  eventId: { type: String, required: true }, title: String, date: String, time: String,
  releaseAt: { type: Date, required: true }, closeAt: { type: Date, required: true },
  paused: { type: Boolean, default: false }, hint: String,
  expiresAt: { type: Date, required: true, expires: 0 },
  questions: [question], players: [player], teams: [team],
  createdBy: String, createdAt: { type: Date, default: Date.now, index: true }
});
module.exports = mongoose.model('LineupShow', schema);
