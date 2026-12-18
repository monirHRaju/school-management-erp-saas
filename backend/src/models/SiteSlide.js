'use strict';

const mongoose = require('mongoose');

const siteSlideSchema = new mongoose.Schema(
  {
    school_id: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    imageUrl: { type: String, required: true, trim: true },
    title: { type: String, trim: true, default: '' },
    titleBn: { type: String, trim: true, default: '' },
    subtitle: { type: String, trim: true, default: '' },
    subtitleBn: { type: String, trim: true, default: '' },
    ctaLabel: { type: String, trim: true, default: '' },
    ctaUrl: { type: String, trim: true, default: '' },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

siteSlideSchema.index({ school_id: 1, order: 1, createdAt: -1 });

module.exports = mongoose.model('SiteSlide', siteSlideSchema);
