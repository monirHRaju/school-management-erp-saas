'use strict';

const mongoose = require('mongoose');

const DEFAULT_SECTIONS = [
  { key: 'slider', enabled: true, order: 1, title: 'Highlights', titleBn: 'প্রধান চিত্রমালা' },
  { key: 'about', enabled: true, order: 2, title: 'About Our Institute', titleBn: 'প্রতিষ্ঠান সম্পর্কে' },
  { key: 'headMessages', enabled: true, order: 3, title: 'Messages from Leadership', titleBn: 'প্রতিষ্ঠান প্রধান ও সভাপতির বাণী' },
  { key: 'notices', enabled: true, order: 4, title: 'Notice Board', titleBn: 'নোটিশ বোর্ড' },
  { key: 'teachers', enabled: true, order: 5, title: 'Our Teachers', titleBn: 'সম্মানিত শিক্ষকমণ্ডলী' },
  { key: 'gallery', enabled: true, order: 6, title: 'Photo & Video Gallery', titleBn: 'ছবি ও ভিডিও গ্যালারি' },
  { key: 'committee', enabled: true, order: 7, title: 'Managing Committee', titleBn: 'পরিচালনা পর্ষদ' },
  { key: 'stats', enabled: true, order: 8, title: 'Student & Campus Statistics', titleBn: 'প্রতিষ্ঠানের পরিসংখ্যান' },
  { key: 'topStudents', enabled: true, order: 9, title: 'Top Achievers', titleBn: 'কৃতি শিক্ষার্থী' },
  { key: 'news', enabled: true, order: 10, title: 'News & Events', titleBn: 'সংবাদ ও কার্যক্রম' },
  { key: 'links', enabled: true, order: 11, title: 'Important Links & Resources', titleBn: 'গুরুত্বপূর্ণ ও প্রয়োজনীয় লিংক' },
];

const sectionSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    enabled: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
    title: { type: String, trim: true, default: '' },
    titleBn: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const classStatSchema = new mongoose.Schema(
  {
    className: { type: String, required: true, trim: true },
    count: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const siteSettingsSchema = new mongoose.Schema(
  {
    school_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'School',
      required: true,
      unique: true,
    },
    isPublished: { type: Boolean, default: false },
    template: {
      type: String,
      enum: ['modern-academic', 'classic-editorial'],
      default: 'modern-academic',
    },
    primaryColor: { type: String, trim: true, default: '#0f766e' },
    accentColor: { type: String, trim: true, default: '#d97706' },
    defaultLanguage: { type: String, enum: ['bn', 'en'], default: 'bn' },

    tagline: { type: String, trim: true, default: '' },
    taglineBn: { type: String, trim: true, default: '' },
    logoUrl: { type: String, trim: true, default: '' },
    faviconUrl: { type: String, trim: true, default: '' },

    topbarNotice: {
      enabled: { type: Boolean, default: true },
      text: { type: String, trim: true, default: '' },
      textBn: { type: String, trim: true, default: '' },
      link: { type: String, trim: true, default: '' },
    },

    instituteCodes: {
      eiin: { type: String, trim: true, default: '' },
      instituteCode: { type: String, trim: true, default: '' },
      centerCode: { type: String, trim: true, default: '' },
      estdYear: { type: String, trim: true, default: '' },
    },

    about: {
      title: { type: String, trim: true, default: 'About Our Institute' },
      titleBn: { type: String, trim: true, default: 'প্রতিষ্ঠান সম্পর্কে' },
      summary: { type: String, trim: true, default: '' },
      summaryBn: { type: String, trim: true, default: '' },
      body: { type: String, default: '' },
      bodyBn: { type: String, default: '' },
      imageUrl: { type: String, trim: true, default: '' },
    },

    contact: {
      address: { type: String, trim: true, default: '' },
      addressBn: { type: String, trim: true, default: '' },
      phones: [{ type: String, trim: true }],
      email: { type: String, trim: true, default: '' },
      officeHours: { type: String, trim: true, default: '' },
      mapEmbedUrl: { type: String, trim: true, default: '' },
    },

    social: {
      facebook: { type: String, trim: true, default: '' },
      youtube: { type: String, trim: true, default: '' },
      whatsapp: { type: String, trim: true, default: '' },
      twitter: { type: String, trim: true, default: '' },
    },

    seo: {
      title: { type: String, trim: true, default: '' },
      description: { type: String, trim: true, default: '' },
      ogImageUrl: { type: String, trim: true, default: '' },
    },

    statsConfig: {
      autoSyncFromErp: { type: Boolean, default: true },
      customTotalStudents: { type: Number, default: null },
      customTotalTeachers: { type: Number, default: null },
      customTotalStaff: { type: Number, default: null },
      classWiseStats: { type: [classStatSchema], default: [] },
    },

    sections: {
      type: [sectionSchema],
      default: () => DEFAULT_SECTIONS.map((s) => ({ ...s })),
    },

    footerText: { type: String, trim: true, default: '' },
    footerTextBn: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

siteSettingsSchema.statics.DEFAULT_SECTIONS = DEFAULT_SECTIONS;

module.exports = mongoose.model('SiteSettings', siteSettingsSchema);
