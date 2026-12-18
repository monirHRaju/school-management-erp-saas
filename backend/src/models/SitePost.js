'use strict';

const mongoose = require('mongoose');

const POST_TYPES = Object.freeze(['notice', 'news', 'event']);

const sitePostSchema = new mongoose.Schema(
  {
    school_id: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    type: { type: String, enum: POST_TYPES, required: true, default: 'notice' },
    title: { type: String, required: true, trim: true },
    titleBn: { type: String, trim: true, default: '' },
    slug: { type: String, required: true, trim: true, lowercase: true },
    summary: { type: String, trim: true, default: '' },
    summaryBn: { type: String, trim: true, default: '' },
    body: { type: String, default: '' },
    bodyBn: { type: String, default: '' },
    coverImageUrl: { type: String, trim: true, default: '' },
    attachmentUrl: { type: String, trim: true, default: '' },
    attachmentName: { type: String, trim: true, default: '' },
    authorName: { type: String, trim: true, default: '' },
    isPinned: { type: Boolean, default: false },
    isPublished: { type: Boolean, default: true },
    publishedAt: { type: Date, default: Date.now },
    sourceNoticeId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolNotice', default: null },
  },
  { timestamps: true }
);

sitePostSchema.index({ school_id: 1, slug: 1 }, { unique: true });
sitePostSchema.index({ school_id: 1, type: 1, isPublished: 1, isPinned: -1, publishedAt: -1 });
sitePostSchema.statics.POST_TYPES = POST_TYPES;

module.exports = mongoose.model('SitePost', sitePostSchema);
