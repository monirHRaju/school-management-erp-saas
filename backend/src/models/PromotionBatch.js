'use strict';

const mongoose = require('mongoose');

const promotionStateSchema = new mongoose.Schema(
  {
    session: { type: String, trim: true, default: '' },
    class: { type: String, trim: true, default: '' },
    section: { type: String, trim: true, default: '' },
    shift: { type: String, trim: true, default: '' },
    group: { type: String, trim: true, default: '' },
    rollNo: { type: String, trim: true, default: '' },
    monthlyFee: { type: Number },
    status: { type: String, trim: true, default: 'active' },
    statusChangedAt: { type: Date },
    statusReason: { type: String, trim: true },
  },
  { _id: false }
);

const promotionBatchItemSchema = new mongoose.Schema(
  {
    student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    studentName: { type: String, trim: true, default: '' },
    action: { type: String, enum: ['promoted', 'repeated', 'graduated'], required: true },
    previousState: { type: promotionStateSchema, required: true },
    nextState: { type: promotionStateSchema, required: true },
    generatedFeeIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Fee' }],
  },
  { _id: false }
);

const promotionBatchSchema = new mongoose.Schema(
  {
    school_id: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    fromSession: { type: String, required: true, trim: true },
    fromClass: { type: String, required: true, trim: true },
    fromSection: { type: String, trim: true, default: '' },
    targetSession: { type: String, required: true, trim: true },
    basis: { type: String, enum: ['annual', 'exam', 'manual'], default: 'manual' },
    exam_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', default: null },
    examName: { type: String, trim: true, default: '' },
    feeOptions: {
      updateMonthlyFee: { type: Boolean, default: false },
      generateSessionFee: { type: Boolean, default: false },
    },
    summary: {
      promoted: { type: Number, default: 0 },
      repeated: { type: Number, default: 0 },
      graduated: { type: Number, default: 0 },
      skipped: { type: Number, default: 0 },
      feesCreated: { type: Number, default: 0 },
    },
    status: { type: String, enum: ['completed', 'rolled_back'], default: 'completed' },
    items: { type: [promotionBatchItemSchema], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    rolledBackAt: { type: Date, default: null },
    rolledBackBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

promotionBatchSchema.index({ school_id: 1, createdAt: -1 });

module.exports = mongoose.model('PromotionBatch', promotionBatchSchema);
