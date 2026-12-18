'use strict';

const mongoose = require('mongoose');

const PERSON_TYPES = Object.freeze([
  'headMessage',
  'chairmanMessage',
  'teacher',
  'committee',
  'staff',
  'topStudent',
]);

const sitePersonSchema = new mongoose.Schema(
  {
    school_id: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    type: { type: String, enum: PERSON_TYPES, required: true },
    name: { type: String, required: true, trim: true },
    nameBn: { type: String, trim: true, default: '' },
    designation: { type: String, trim: true, default: '' },
    designationBn: { type: String, trim: true, default: '' },
    photoUrl: { type: String, trim: true, default: '' },
    message: { type: String, default: '' },
    messageBn: { type: String, default: '' },
    qualification: { type: String, trim: true, default: '' },
    department: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, default: '' },
    tenure: { type: String, trim: true, default: '' },
    // Fields for topStudent highlights
    className: { type: String, trim: true, default: '' },
    roll: { type: String, trim: true, default: '' },
    achievement: { type: String, trim: true, default: '' },
    social: {
      facebook: { type: String, trim: true, default: '' },
      whatsapp: { type: String, trim: true, default: '' },
      email: { type: String, trim: true, default: '' },
    },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

sitePersonSchema.index({ school_id: 1, type: 1, order: 1, createdAt: 1 });
sitePersonSchema.statics.PERSON_TYPES = PERSON_TYPES;

module.exports = mongoose.model('SitePerson', sitePersonSchema);
