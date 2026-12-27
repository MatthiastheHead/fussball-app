const mongoose = require('mongoose');
const { Schema } = mongoose;
const question = new Schema({ prompt: String, options: [String], correct: Number, explanation: String, topic: String }, { _id: false });
const player = new Schema({ id: String, name: String, digest: String }, { _id: false });
const spot = new Schema({ name: String, role: String, position: String, x: Number, y: Number, number: String, captain: Boolean, photo: { type: String, default: '', maxlength: 180000 } }, { _id: false });
const team = new Schema({ formation: String, fieldPlayers: Number, lineup: [spot] }, { _id: false });
const feedback = new Schema({ rating: {type:Number,required:true,min:1,max:5,validate:Number.isInteger}, comment: {type:String,default:'',maxlength:350}, wish: {type:String,default:'',maxlength:350}, trainer: {type:Boolean,default:false} }, {_id:false});
const schema = new Schema({
  eventId: { type: String, required: true }, surface: { type: String, enum: ['hall','grass'], default: 'hall' }, title: String, date: String, time: String, showPhotos: { type: Boolean, default: true },
  releaseAt: { type: Date, required: true }, closeAt: { type: Date, required: true },
  paused: { type: Boolean, default: false }, hint: String,
  expiresAt: { type: Date, required: true, expires: 0 },
  moodVotes: { type: Map, of: { type: Number, min: 0, max: 4 }, default: undefined },
  moodRevision: { type: Number, default: 0 },
  teamFeedback: { type: Map, of: feedback, default: undefined },
  lineupFeedback: { type: Map, of: feedback, default: undefined },
  questions: [question], players: [player], accessPlayers: [player], teams: [team],
  createdBy: String, createdAt: { type: Date, default: Date.now, index: true }
});
module.exports = mongoose.model('LineupShow', schema);
