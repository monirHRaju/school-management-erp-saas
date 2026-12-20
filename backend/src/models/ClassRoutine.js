'use strict';

const mongoose = require('mongoose');

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const periodSchema = new mongoose.Schema(
  {
    periodNo: { type: Number, required: true, min: 1 },
    startTime: { type: String, trim: true, default: '' },
    endTime: { type: String, trim: true, default: '' },
    subject: { type: String, required: true, trim: true },
    teacherName: { type: String, trim: true, default: '' },
    room: { type: String, trim: true, default: '' },
  },
  { _id: true }
);

const classRoutineSchema = new mongoose.Schema(
  {
    school_id: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    class: { type: String, required: true, trim: true },
    section: { type: String, trim: true, default: '' },
    day: { type: String, enum: WEEKDAYS, required: true },
    periods: { type: [periodSchema], default: [] },
  },
  { timestamps: true }
);

classRoutineSchema.index({ school_id: 1, class: 1, section: 1, day: 1 }, { unique: true });

module.exports = mongoose.model('ClassRoutine', classRoutineSchema);
module.exports.WEEKDAYS = WEEKDAYS;
