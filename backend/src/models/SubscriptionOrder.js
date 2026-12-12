'use strict';

const mongoose = require('mongoose');

const subscriptionOrderSchema = new mongoose.Schema(
  {
    school_id: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    requested_plan_slug: { type: String, required: true, lowercase: true, trim: true },
    plan_name: { type: String, trim: true, default: '' },
    billing_cycle: { type: String, enum: ['monthly', 'yearly'], default: 'monthly' },
    duration_months: { type: Number, required: true, min: 1, max: 36, default: 1 },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'BDT' },

    payment_method: {
      type: String,
      enum: ['bkash', 'nagad', 'rocket', 'bank', 'manual'],
      default: 'bkash',
      required: true,
    },
    sender_last4: { type: String, trim: true, default: null },
    manual_trxid: { type: String, trim: true, default: null },
    note: { type: String, trim: true, default: '' },

    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },
    admin_note: { type: String, trim: true, default: null },
    reject_reason: { type: String, trim: true, default: null },
    reviewed_by: { type: mongoose.Schema.Types.ObjectId, ref: 'SuperAdmin', default: null },
    reviewed_at: { type: Date, default: null },
  },
  { timestamps: true }
);

subscriptionOrderSchema.index({ school_id: 1, createdAt: -1 });
subscriptionOrderSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('SubscriptionOrder', subscriptionOrderSchema);
