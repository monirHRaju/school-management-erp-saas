const mongoose = require('mongoose');

const homeworkCompletionSchema = new mongoose.Schema(
  {
    school_id: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    homework_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Homework', required: true },
    student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    completed_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    note: { type: String, trim: true, default: '' },
    completedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

homeworkCompletionSchema.index(
  { school_id: 1, homework_id: 1, student_id: 1 },
  { unique: true }
);
homeworkCompletionSchema.index({ school_id: 1, student_id: 1 });

module.exports = mongoose.model('HomeworkCompletion', homeworkCompletionSchema);
