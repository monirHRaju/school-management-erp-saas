'use strict';

const express = require('express');
const mongoose = require('mongoose');
const {
  uploadBase64Image,
  deleteR2ImageByUrl,
  StorageError,
} = require('../utils/r2Storage');
const User = require('../models/User');
const authMiddleware = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

const MAX_PROFILE_PHOTO_SIZE = 2 * 1024 * 1024; // 2 MB input limit

// ── GET /api/profile — get own profile ───────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const user = await User.findOne({
      _id: req.user._id,
      school_id: new mongoose.Types.ObjectId(req.schoolId),
    }).lean();

    if (!user) return res.status(404).json({ success: false, error: 'User not found' });

    delete user.passwordHash;
    res.json({ success: true, data: user });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── PATCH /api/profile — update own profile ───────────────────────────────────
router.patch('/', async (req, res) => {
  try {
    const {
      name, phone, address, dateOfBirth, gender, religion,
      designation, qualification, experience, subjects, joiningDate,
      photoBase64,
    } = req.body;

    const schoolObjectId = new mongoose.Types.ObjectId(req.schoolId);
    const update = {};

    if (name !== undefined && name.trim()) update.name = name.trim();
    if (phone !== undefined) update.phone = phone ? phone.trim() : undefined;
    if (address !== undefined) update.address = address ? address.trim() : undefined;
    if (dateOfBirth !== undefined) update.dateOfBirth = dateOfBirth ? new Date(dateOfBirth) : undefined;
    if (gender !== undefined) update.gender = gender || undefined;
    if (religion !== undefined) update.religion = religion ? religion.trim() : undefined;
    if (designation !== undefined) update.designation = designation ? designation.trim() : undefined;
    if (qualification !== undefined) update.qualification = qualification ? qualification.trim() : undefined;
    if (experience !== undefined) update.experience = experience ? experience.trim() : undefined;
    if (subjects !== undefined) update.subjects = Array.isArray(subjects) ? subjects.filter(Boolean) : [];
    if (joiningDate !== undefined) update.joiningDate = joiningDate ? new Date(joiningDate) : undefined;

    let previousPhotoUrl = null;

    // Photo upload via Cloudflare R2
    if (photoBase64) {
      const existingUser = await User.findOne({
        _id: req.user._id,
        school_id: schoolObjectId,
      })
        .select('photoUrl')
        .lean();

      if (!existingUser) {
        return res.status(404).json({ success: false, error: 'User not found' });
      }
      previousPhotoUrl = existingUser.photoUrl || null;

      const result = await uploadBase64Image(photoBase64, {
        schoolId: req.schoolId,
        category: 'profiles',
        maxWidth: 400,
        maxHeight: 400,
        maxInputBytes: MAX_PROFILE_PHOTO_SIZE,
      });
      update.photoUrl = result.url;
    }

    if (Object.keys(update).length === 0) {
      return res.status(400).json({ success: false, error: 'Nothing to update' });
    }

    const user = await User.findOneAndUpdate(
      { _id: req.user._id, school_id: schoolObjectId },
      { $set: update },
      { new: true, runValidators: true }
    ).lean();

    if (!user) return res.status(404).json({ success: false, error: 'User not found' });

    if (previousPhotoUrl && update.photoUrl && previousPhotoUrl !== update.photoUrl) {
      await deleteR2ImageByUrl(previousPhotoUrl);
    }

    delete user.passwordHash;
    res.json({ success: true, data: user });
  } catch (err) {
    if (err instanceof StorageError) {
      return res.status(err.statusCode).json({
        success: false,
        error: err.message,
        ...(err.code ? { code: err.code } : {}),
        ...(err.metric ? { metric: err.metric } : {}),
      });
    }
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
