'use strict';

const mongoose = require('mongoose');

const siteLinkSchema = new mongoose.Schema(
  {
    school_id: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    group: { type: String, enum: ['important', 'useful', 'footer'], default: 'important' },
    label: { type: String, required: true, trim: true },
    labelBn: { type: String, trim: true, default: '' },
    url: { type: String, required: true, trim: true },
    openInNewTab: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

siteLinkSchema.index({ school_id: 1, group: 1, order: 1, createdAt: 1 });

module.exports = mongoose.model('SiteLink', siteLinkSchema);
