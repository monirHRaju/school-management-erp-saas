'use strict';

const mongoose = require('mongoose');

const feePaymentRequestSchema = new mongoose.Schema(
  {
    school_id: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    fee_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Fee', required: true },
    guardian_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true, min: 1 },
    paymentMethod: {
      type: String,
      enum: ['bkash', 'nagad', 'rocket', 'bank', 'cash', 'other'],
      default: 'bkash',
    },
    transactionId: { type: String, required: true, trim: true },
    senderPhone: { type: String, trim: true, default: '' },
    note: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    rejectionReason: { type: String, trim: true, default: '' },
    feePaymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeePayment', default: null },
  },
  { timestamps: true }
);

feePaymentRequestSchema.index({ school_id: 1, status: 1, createdAt: -1 });
feePaymentRequestSchema.index({ school_id: 1, guardian_id: 1, createdAt: -1 });
feePaymentRequestSchema.index({ school_id: 1, fee_id: 1 });

module.exports = mongoose.model('FeePaymentRequest', feePaymentRequestSchema);
