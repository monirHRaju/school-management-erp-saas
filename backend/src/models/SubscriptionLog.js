'use strict';

const mongoose = require('mongoose');

const subscriptionLogSchema = new mongoose.Schema(
  {
    school_id: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    action: {
      type: String,
      enum: [
        'plan_changed',
        'renewed',
        'limits_overridden',
        'features_overridden',
        'status_changed',
        'suspended',
        'reactivated',
        'order_approved',
        'order_rejected',
      ],
      required: true,
    },
    from_plan: { type: String, default: null },
    to_plan: { type: String, default: null },
    actor_type: {
      type: String,
      enum: ['super_admin', 'school_admin', 'system'],
      default: 'super_admin',
    },
    actor_id: { type: mongoose.Schema.Types.ObjectId, default: null },
    actor_name: { type: String, default: '' },
    note: { type: String, trim: true, default: '' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

subscriptionLogSchema.index({ school_id: 1, createdAt: -1 });

module.exports = mongoose.model('SubscriptionLog', subscriptionLogSchema);
