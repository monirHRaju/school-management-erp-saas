'use strict';

const express = require('express');
const authMiddleware = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { requireActiveTenant, hasFeature } = require('../middleware/planGate');
const { uploadBase64Image, StorageError } = require('../utils/r2Storage');

const router = express.Router();

const MAX_STUDENT_PHOTO_SIZE = 500 * 1024; // 500 KB input limit
const MAX_LOGO_SIZE = 2 * 1024 * 1024; // 2 MB input limit

router.use(authMiddleware);
router.use(requireActiveTenant());
router.use(requireRole('admin', 'staff'));

// POST /api/students/photo - upload student photo (or school logo when type === 'logo') to Cloudflare R2
router.post('/', async (req, res) => {
  try {
    const { image, type } = req.body || {};
    if (!image || typeof image !== 'string') {
      return res.status(400).json({ success: false, error: 'Image is required' });
    }

    const isLogo = type === 'logo';
    if (isLogo) {
      if (req.user.role !== 'admin') {
        return res.status(403).json({
          success: false,
          error: 'Only school admin can upload school logo',
        });
      }
      const canBrand = await hasFeature(req.schoolId, 'customBranding');
      if (!canBrand) {
        return res.status(403).json({
          success: false,
          code: 'PLAN_FEATURE_REQUIRED',
          feature: 'customBranding',
          error: 'Custom school logo & branding requires a higher subscription plan. Please upgrade.',
        });
      }
    }

    const uploadResult = await uploadBase64Image(image, {
      schoolId: req.schoolId,
      category: isLogo ? 'logos' : 'students',
      maxWidth: isLogo ? 400 : 600,
      maxHeight: isLogo ? 400 : 600,
      maxInputBytes: isLogo ? MAX_LOGO_SIZE : MAX_STUDENT_PHOTO_SIZE,
      quality: isLogo ? 85 : 78,
    });

    res.json({
      success: true,
      data: {
        url: uploadResult.url,
        publicId: uploadResult.key,
      },
    });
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
