'use strict';

const mongoose = require('mongoose');

const siteGalleryItemSchema = new mongoose.Schema(
  {
    school_id: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    mediaType: { type: String, enum: ['photo', 'video'], default: 'photo' },
    album: { type: String, trim: true, default: 'General' },
    title: { type: String, trim: true, default: '' },
    titleBn: { type: String, trim: true, default: '' },
    caption: { type: String, trim: true, default: '' },
    captionBn: { type: String, trim: true, default: '' },
    imageUrl: { type: String, trim: true, default: '' },
    videoUrl: { type: String, trim: true, default: '' },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

siteGalleryItemSchema.index({ school_id: 1, mediaType: 1, order: 1, createdAt: -1 });

module.exports = mongoose.model('SiteGalleryItem', siteGalleryItemSchema);
