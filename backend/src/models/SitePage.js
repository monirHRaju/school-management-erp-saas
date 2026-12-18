'use strict';

const mongoose = require('mongoose');

const sitePageSchema = new mongoose.Schema(
  {
    school_id: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    title: { type: String, required: true, trim: true },
    titleBn: { type: String, trim: true, default: '' },
    slug: { type: String, required: true, trim: true, lowercase: true },
    body: { type: String, default: '' },
    bodyBn: { type: String, default: '' },
    coverImageUrl: { type: String, trim: true, default: '' },
    showInMenu: { type: Boolean, default: true },
    menuGroup: {
      type: String,
      enum: ['', 'about', 'academic', 'admission', 'administration', 'info'],
      default: '',
    },
    order: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true }
);

sitePageSchema.index({ school_id: 1, slug: 1 }, { unique: true });
sitePageSchema.index({ school_id: 1, showInMenu: 1, isPublished: 1, order: 1 });

module.exports = mongoose.model('SitePage', sitePageSchema);
