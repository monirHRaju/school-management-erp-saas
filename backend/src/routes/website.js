'use strict';

const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const authMiddleware = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { requireActiveTenant, requireFeature } = require('../middleware/planGate');
const {
  uploadBase64Image,
  deleteR2ImageByUrl,
  StorageError,
} = require('../utils/r2Storage');
const { sanitizeHtml, sanitizeUrl } = require('../utils/sanitizeHtml');
const School = require('../models/School');
const SchoolNotice = require('../models/SchoolNotice');
const User = require('../models/User');
const SiteSettings = require('../models/SiteSettings');
const SiteSlide = require('../models/SiteSlide');
const SitePerson = require('../models/SitePerson');
const SitePost = require('../models/SitePost');
const SiteGalleryItem = require('../models/SiteGalleryItem');
const SiteLink = require('../models/SiteLink');
const SitePage = require('../models/SitePage');
const {
  ensureSiteSettings,
  computePublicStats,
  ensureUniqueModelSlug,
  invalidatePublicSiteCache,
} = require('../services/websiteService');

const router = express.Router();

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

router.use(authMiddleware);
router.use(requireActiveTenant());
router.use(requireRole('admin', 'staff'));
router.use(requireFeature('website'));

// GET /api/website/overview — settings, counts, live stats preview, and preview token
router.get('/overview', async (req, res) => {
  try {
    const schoolId = req.schoolId;
    const [school, settings, slidesCount, peopleCount, postsCount, galleryCount, linksCount, pagesCount] =
      await Promise.all([
        School.findById(schoolId).select('name nameBn slug logoUrl contact address').lean(),
        ensureSiteSettings(schoolId),
        SiteSlide.countDocuments({ school_id: schoolId }),
        SitePerson.countDocuments({ school_id: schoolId }),
        SitePost.countDocuments({ school_id: schoolId }),
        SiteGalleryItem.countDocuments({ school_id: schoolId }),
        SiteLink.countDocuments({ school_id: schoolId }),
        SitePage.countDocuments({ school_id: schoolId }),
      ]);

    if (!school || !settings) {
      return res.status(404).json({ success: false, error: 'School not found' });
    }

    const statsPreview = await computePublicStats(schoolId, settings);
    const previewToken = jwt.sign(
      { schoolId: String(schoolId), purpose: 'website_preview' },
      process.env.JWT_SECRET,
      { expiresIn: '2h' }
    );

    res.json({
      success: true,
      data: {
        school,
        settings,
        counts: {
          slides: slidesCount,
          people: peopleCount,
          posts: postsCount,
          gallery: galleryCount,
          links: linksCount,
          pages: pagesCount,
        },
        statsPreview,
        previewToken,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/website/settings — update SiteSettings
router.put('/settings', async (req, res) => {
  try {
    const schoolId = req.schoolId;
    const prevSettings = await ensureSiteSettings(schoolId);
    const body = req.body || {};
    const update = {};

    if (body.isPublished !== undefined) update.isPublished = Boolean(body.isPublished);
    if (body.template !== undefined && ['modern-academic', 'classic-editorial'].includes(body.template)) {
      update.template = body.template;
    }
    if (body.primaryColor !== undefined) {
      const c = String(body.primaryColor).trim();
      if (!HEX_COLOR_RE.test(c)) {
        return res.status(400).json({ success: false, error: 'primaryColor must be a 6-digit hex color' });
      }
      update.primaryColor = c;
    }
    if (body.accentColor !== undefined) {
      const c = String(body.accentColor).trim();
      if (!HEX_COLOR_RE.test(c)) {
        return res.status(400).json({ success: false, error: 'accentColor must be a 6-digit hex color' });
      }
      update.accentColor = c;
    }
    if (body.defaultLanguage !== undefined && ['bn', 'en'].includes(body.defaultLanguage)) {
      update.defaultLanguage = body.defaultLanguage;
    }

    if (body.tagline !== undefined) update.tagline = String(body.tagline).trim();
    if (body.taglineBn !== undefined) update.taglineBn = String(body.taglineBn).trim();
    if (body.logoUrl !== undefined) update.logoUrl = sanitizeUrl(body.logoUrl);
    if (body.faviconUrl !== undefined) update.faviconUrl = sanitizeUrl(body.faviconUrl);
    if (body.footerText !== undefined) update.footerText = String(body.footerText).trim();
    if (body.footerTextBn !== undefined) update.footerTextBn = String(body.footerTextBn).trim();

    if (body.topbarNotice && typeof body.topbarNotice === 'object') {
      update.topbarNotice = {
        enabled: body.topbarNotice.enabled !== false,
        text: String(body.topbarNotice.text || '').trim(),
        textBn: String(body.topbarNotice.textBn || '').trim(),
        link: sanitizeUrl(body.topbarNotice.link),
      };
    }

    if (body.instituteCodes && typeof body.instituteCodes === 'object') {
      update.instituteCodes = {
        eiin: String(body.instituteCodes.eiin || '').trim(),
        instituteCode: String(body.instituteCodes.instituteCode || '').trim(),
        centerCode: String(body.instituteCodes.centerCode || '').trim(),
        estdYear: String(body.instituteCodes.estdYear || '').trim(),
      };
    }

    if (body.about && typeof body.about === 'object') {
      update.about = {
        title: String(body.about.title || '').trim(),
        titleBn: String(body.about.titleBn || '').trim(),
        summary: String(body.about.summary || '').trim(),
        summaryBn: String(body.about.summaryBn || '').trim(),
        body: sanitizeHtml(body.about.body || ''),
        bodyBn: sanitizeHtml(body.about.bodyBn || ''),
        imageUrl: sanitizeUrl(body.about.imageUrl),
      };
    }

    if (body.contact && typeof body.contact === 'object') {
      const phones = Array.isArray(body.contact.phones)
        ? body.contact.phones.map((p) => String(p).trim()).filter(Boolean).slice(0, 6)
        : [];
      update.contact = {
        address: String(body.contact.address || '').trim(),
        addressBn: String(body.contact.addressBn || '').trim(),
        phones,
        email: String(body.contact.email || '').trim(),
        officeHours: String(body.contact.officeHours || '').trim(),
        mapEmbedUrl: sanitizeUrl(body.contact.mapEmbedUrl, { allowRelative: false }),
      };
    }

    if (body.social && typeof body.social === 'object') {
      update.social = {
        facebook: sanitizeUrl(body.social.facebook, { allowRelative: false }),
        youtube: sanitizeUrl(body.social.youtube, { allowRelative: false }),
        whatsapp: String(body.social.whatsapp || '').trim(),
        twitter: sanitizeUrl(body.social.twitter, { allowRelative: false }),
      };
    }

    if (body.seo && typeof body.seo === 'object') {
      update.seo = {
        title: String(body.seo.title || '').trim().slice(0, 120),
        description: String(body.seo.description || '').trim().slice(0, 300),
        ogImageUrl: sanitizeUrl(body.seo.ogImageUrl),
      };
    }

    if (body.statsConfig && typeof body.statsConfig === 'object') {
      const toNumOrNull = (v) => {
        if (v === null || v === undefined || v === '') return null;
        const n = Number(v);
        return Number.isNaN(n) || n < 0 ? null : n;
      };
      const classWiseStats = Array.isArray(body.statsConfig.classWiseStats)
        ? body.statsConfig.classWiseStats
            .filter((c) => c && String(c.className || '').trim())
            .map((c) => ({
              className: String(c.className).trim(),
              count: Math.max(0, Number(c.count) || 0),
            }))
        : [];
      update.statsConfig = {
        autoSyncFromErp: body.statsConfig.autoSyncFromErp !== false,
        customTotalStudents: toNumOrNull(body.statsConfig.customTotalStudents),
        customTotalTeachers: toNumOrNull(body.statsConfig.customTotalTeachers),
        customTotalStaff: toNumOrNull(body.statsConfig.customTotalStaff),
        classWiseStats,
      };
    }

    if (Array.isArray(body.sections)) {
      const validKeys = new Set(SiteSettings.DEFAULT_SECTIONS.map((s) => s.key));
      const cleanSections = body.sections
        .filter((s) => s && validKeys.has(s.key))
        .map((s, idx) => ({
          key: s.key,
          enabled: Boolean(s.enabled),
          order: Number.isFinite(Number(s.order)) ? Number(s.order) : idx + 1,
          title: String(s.title || '').trim(),
          titleBn: String(s.titleBn || '').trim(),
        }));
      if (cleanSections.length > 0) {
        update.sections = cleanSections;
      }
    }

    const updated = await SiteSettings.findOneAndUpdate(
      { school_id: schoolId },
      { $set: update },
      { new: true, runValidators: true }
    ).lean();

    // Clean up replaced website branding/SEO/about R2 images
    const prevUrls = [
      [prevSettings?.logoUrl, update.logoUrl],
      [prevSettings?.faviconUrl, update.faviconUrl],
      [prevSettings?.about?.imageUrl, update.about?.imageUrl],
      [prevSettings?.seo?.ogImageUrl, update.seo?.ogImageUrl],
    ];
    for (const [oldUrl, nextUrl] of prevUrls) {
      if (oldUrl && nextUrl !== undefined && oldUrl !== nextUrl) {
        await deleteR2ImageByUrl(oldUrl);
      }
    }

    invalidatePublicSiteCache(schoolId);
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/website/upload — upload website image to Cloudflare R2
router.post('/upload', async (req, res) => {
  try {
    const { image, folder = 'general' } = req.body || {};
    if (!image || typeof image !== 'string') {
      return res.status(400).json({ success: false, error: 'Image is required' });
    }
    if (!image.startsWith('data:image/')) {
      return res.status(400).json({ success: false, error: 'Only image uploads are allowed' });
    }

    const safeSubfolder = String(folder).replace(/[^a-z0-9_-]/gi, '').slice(0, 30) || 'general';
    const uploadResult = await uploadBase64Image(image, {
      schoolId: req.schoolId,
      category: 'website',
      subfolder: safeSubfolder,
      maxWidth: 1600,
      maxHeight: 1200,
      maxInputBytes: MAX_UPLOAD_BYTES,
      quality: 82,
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

/**
 * Parameterized CRUD factory for school-scoped website collections so all 6
 * content resources share identical tenant isolation, sorting, and cache invalidation.
 */
function mountResourceCrud(
  path,
  Model,
  { sort = { order: 1, createdAt: -1 }, filterKeys = [], imageFields = [], preparePayload }
) {
  // LIST
  router.get(`/${path}`, async (req, res) => {
    try {
      const filter = { school_id: req.schoolId };
      for (const fk of filterKeys) {
        if (req.query[fk] !== undefined && req.query[fk] !== '') {
          filter[fk] = String(req.query[fk]);
        }
      }
      const items = await Model.find(filter).sort(sort).lean();
      res.json({ success: true, data: items });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // CREATE
  router.post(`/${path}`, async (req, res) => {
    try {
      const payload = await preparePayload(req.body || {}, req, null);
      const doc = await Model.create({ ...payload, school_id: req.schoolId });
      invalidatePublicSiteCache(req.schoolId);
      res.status(201).json({ success: true, data: doc });
    } catch (err) {
      const status = err.statusCode || (err.name === 'ValidationError' ? 400 : 500);
      res.status(status).json({ success: false, error: err.message });
    }
  });

  // UPDATE
  router.put(`/${path}/:id`, async (req, res) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ success: false, error: 'Invalid item id' });
      }
      const existing = await Model.findOne({ _id: req.params.id, school_id: req.schoolId });
      if (!existing) {
        return res.status(404).json({ success: false, error: 'Item not found' });
      }
      const oldImages = imageFields.map((f) => [f, existing[f]]).filter(([, v]) => Boolean(v));
      const payload = await preparePayload(req.body || {}, req, existing);
      Object.assign(existing, payload);
      await existing.save();
      for (const [field, oldUrl] of oldImages) {
        if (existing[field] !== oldUrl) {
          await deleteR2ImageByUrl(oldUrl);
        }
      }
      invalidatePublicSiteCache(req.schoolId);
      res.json({ success: true, data: existing });
    } catch (err) {
      const status = err.statusCode || (err.name === 'ValidationError' ? 400 : 500);
      res.status(status).json({ success: false, error: err.message });
    }
  });

  // DELETE
  router.delete(`/${path}/:id`, async (req, res) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ success: false, error: 'Invalid item id' });
      }
      const deleted = await Model.findOneAndDelete({ _id: req.params.id, school_id: req.schoolId });
      if (!deleted) {
        return res.status(404).json({ success: false, error: 'Item not found' });
      }
      for (const field of imageFields) {
        if (deleted[field]) {
          await deleteR2ImageByUrl(deleted[field]);
        }
      }
      invalidatePublicSiteCache(req.schoolId);
      res.json({ success: true, message: 'Deleted' });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
}

function badRequest(msg) {
  const err = new Error(msg);
  err.statusCode = 400;
  return err;
}

mountResourceCrud('slides', SiteSlide, {
  sort: { order: 1, createdAt: -1 },
  imageFields: ['imageUrl'],
  preparePayload: async (b, _req, existing) => {
    const imageUrl = b.imageUrl !== undefined ? sanitizeUrl(b.imageUrl) : existing?.imageUrl;
    if (!imageUrl) throw badRequest('Valid imageUrl is required');
    return {
      imageUrl,
      title: b.title !== undefined ? String(b.title).trim() : existing?.title || '',
      titleBn: b.titleBn !== undefined ? String(b.titleBn).trim() : existing?.titleBn || '',
      subtitle: b.subtitle !== undefined ? String(b.subtitle).trim() : existing?.subtitle || '',
      subtitleBn: b.subtitleBn !== undefined ? String(b.subtitleBn).trim() : existing?.subtitleBn || '',
      ctaLabel: b.ctaLabel !== undefined ? String(b.ctaLabel).trim() : existing?.ctaLabel || '',
      ctaUrl: b.ctaUrl !== undefined ? sanitizeUrl(b.ctaUrl) : existing?.ctaUrl || '',
      order: b.order !== undefined ? Number(b.order) || 0 : existing?.order || 0,
      isActive: b.isActive !== undefined ? Boolean(b.isActive) : existing ? existing.isActive : true,
    };
  },
});

mountResourceCrud('people', SitePerson, {
  sort: { order: 1, createdAt: 1 },
  filterKeys: ['type'],
  imageFields: ['photoUrl'],
  preparePayload: async (b, _req, existing) => {
    const type = b.type !== undefined ? b.type : existing?.type;
    if (!SitePerson.PERSON_TYPES.includes(type)) {
      throw badRequest(`type must be one of: ${SitePerson.PERSON_TYPES.join(', ')}`);
    }
    const name = b.name !== undefined ? String(b.name).trim() : existing?.name;
    if (!name) throw badRequest('name is required');
    const rawSocial = b.social && typeof b.social === 'object' ? b.social : existing?.social || {};
    return {
      type,
      name,
      nameBn: b.nameBn !== undefined ? String(b.nameBn).trim() : existing?.nameBn || '',
      designation: b.designation !== undefined ? String(b.designation).trim() : existing?.designation || '',
      designationBn: b.designationBn !== undefined ? String(b.designationBn).trim() : existing?.designationBn || '',
      photoUrl: b.photoUrl !== undefined ? sanitizeUrl(b.photoUrl) : existing?.photoUrl || '',
      message: b.message !== undefined ? sanitizeHtml(b.message) : existing?.message || '',
      messageBn: b.messageBn !== undefined ? sanitizeHtml(b.messageBn) : existing?.messageBn || '',
      qualification: b.qualification !== undefined ? String(b.qualification).trim() : existing?.qualification || '',
      department: b.department !== undefined ? String(b.department).trim() : existing?.department || '',
      phone: b.phone !== undefined ? String(b.phone).trim() : existing?.phone || '',
      email: b.email !== undefined ? String(b.email).trim() : existing?.email || '',
      tenure: b.tenure !== undefined ? String(b.tenure).trim() : existing?.tenure || '',
      className: b.className !== undefined ? String(b.className).trim() : existing?.className || '',
      roll: b.roll !== undefined ? String(b.roll).trim() : existing?.roll || '',
      achievement: b.achievement !== undefined ? String(b.achievement).trim() : existing?.achievement || '',
      social: {
        facebook: sanitizeUrl(rawSocial.facebook, { allowRelative: false }),
        whatsapp: String(rawSocial.whatsapp || '').trim(),
        email: String(rawSocial.email || '').trim(),
      },
      order: b.order !== undefined ? Number(b.order) || 0 : existing?.order || 0,
      isActive: b.isActive !== undefined ? Boolean(b.isActive) : existing ? existing.isActive : true,
    };
  },
});

mountResourceCrud('posts', SitePost, {
  sort: { isPinned: -1, publishedAt: -1, createdAt: -1 },
  filterKeys: ['type'],
  imageFields: ['coverImageUrl'],
  preparePayload: async (b, req, existing) => {
    const type = b.type !== undefined ? b.type : existing?.type || 'notice';
    if (!SitePost.POST_TYPES.includes(type)) {
      throw badRequest(`type must be one of: ${SitePost.POST_TYPES.join(', ')}`);
    }
    const title = b.title !== undefined ? String(b.title).trim() : existing?.title;
    if (!title) throw badRequest('title is required');
    const slugInput = b.slug !== undefined ? b.slug : existing?.slug || title;
    const slug = await ensureUniqueModelSlug(
      SitePost,
      req.schoolId,
      slugInput,
      type,
      existing?._id || null
    );
    return {
      type,
      title,
      titleBn: b.titleBn !== undefined ? String(b.titleBn).trim() : existing?.titleBn || '',
      slug,
      summary: b.summary !== undefined ? String(b.summary).trim() : existing?.summary || '',
      summaryBn: b.summaryBn !== undefined ? String(b.summaryBn).trim() : existing?.summaryBn || '',
      body: b.body !== undefined ? sanitizeHtml(b.body) : existing?.body || '',
      bodyBn: b.bodyBn !== undefined ? sanitizeHtml(b.bodyBn) : existing?.bodyBn || '',
      coverImageUrl: b.coverImageUrl !== undefined ? sanitizeUrl(b.coverImageUrl) : existing?.coverImageUrl || '',
      attachmentUrl: b.attachmentUrl !== undefined ? sanitizeUrl(b.attachmentUrl) : existing?.attachmentUrl || '',
      attachmentName: b.attachmentName !== undefined ? String(b.attachmentName).trim() : existing?.attachmentName || '',
      authorName: b.authorName !== undefined ? String(b.authorName).trim() : existing?.authorName || req.user?.name || 'Admin',
      isPinned: b.isPinned !== undefined ? Boolean(b.isPinned) : existing?.isPinned || false,
      isPublished: b.isPublished !== undefined ? Boolean(b.isPublished) : existing ? existing.isPublished : true,
      publishedAt: b.publishedAt ? new Date(b.publishedAt) : existing?.publishedAt || new Date(),
    };
  },
});

mountResourceCrud('gallery', SiteGalleryItem, {
  sort: { order: 1, createdAt: -1 },
  filterKeys: ['mediaType', 'album'],
  imageFields: ['imageUrl'],
  preparePayload: async (b, _req, existing) => {
    const mediaType = b.mediaType !== undefined ? b.mediaType : existing?.mediaType || 'photo';
    if (!['photo', 'video'].includes(mediaType)) {
      throw badRequest('mediaType must be photo or video');
    }
    const imageUrl = b.imageUrl !== undefined ? sanitizeUrl(b.imageUrl) : existing?.imageUrl || '';
    const videoUrl =
      b.videoUrl !== undefined ? sanitizeUrl(b.videoUrl, { allowRelative: false }) : existing?.videoUrl || '';
    if (mediaType === 'photo' && !imageUrl) throw badRequest('imageUrl is required for photos');
    if (mediaType === 'video' && !videoUrl) throw badRequest('videoUrl is required for videos');
    return {
      mediaType,
      album: b.album !== undefined ? String(b.album).trim() || 'General' : existing?.album || 'General',
      title: b.title !== undefined ? String(b.title).trim() : existing?.title || '',
      titleBn: b.titleBn !== undefined ? String(b.titleBn).trim() : existing?.titleBn || '',
      caption: b.caption !== undefined ? String(b.caption).trim() : existing?.caption || '',
      captionBn: b.captionBn !== undefined ? String(b.captionBn).trim() : existing?.captionBn || '',
      imageUrl,
      videoUrl,
      order: b.order !== undefined ? Number(b.order) || 0 : existing?.order || 0,
      isActive: b.isActive !== undefined ? Boolean(b.isActive) : existing ? existing.isActive : true,
    };
  },
});

mountResourceCrud('links', SiteLink, {
  sort: { order: 1, createdAt: 1 },
  filterKeys: ['group'],
  preparePayload: async (b, _req, existing) => {
    const group = b.group !== undefined ? b.group : existing?.group || 'important';
    if (!['important', 'useful', 'footer'].includes(group)) {
      throw badRequest('group must be important, useful, or footer');
    }
    const label = b.label !== undefined ? String(b.label).trim() : existing?.label;
    const url = b.url !== undefined ? sanitizeUrl(b.url) : existing?.url;
    if (!label) throw badRequest('label is required');
    if (!url) throw badRequest('Valid url is required');
    return {
      group,
      label,
      labelBn: b.labelBn !== undefined ? String(b.labelBn).trim() : existing?.labelBn || '',
      url,
      openInNewTab: b.openInNewTab !== undefined ? Boolean(b.openInNewTab) : existing ? existing.openInNewTab : true,
      order: b.order !== undefined ? Number(b.order) || 0 : existing?.order || 0,
      isActive: b.isActive !== undefined ? Boolean(b.isActive) : existing ? existing.isActive : true,
    };
  },
});

mountResourceCrud('pages', SitePage, {
  sort: { order: 1, createdAt: 1 },
  imageFields: ['coverImageUrl'],
  preparePayload: async (b, req, existing) => {
    const title = b.title !== undefined ? String(b.title).trim() : existing?.title;
    if (!title) throw badRequest('title is required');
    const slugInput = b.slug !== undefined ? b.slug : existing?.slug || title;
    const slug = await ensureUniqueModelSlug(
      SitePage,
      req.schoolId,
      slugInput,
      'page',
      existing?._id || null
    );
    const menuGroup = b.menuGroup !== undefined ? String(b.menuGroup).trim() : existing?.menuGroup || '';
    if (!['', 'about', 'academic', 'admission', 'administration', 'info'].includes(menuGroup)) {
      throw badRequest('Invalid menuGroup');
    }
    return {
      title,
      titleBn: b.titleBn !== undefined ? String(b.titleBn).trim() : existing?.titleBn || '',
      slug,
      body: b.body !== undefined ? sanitizeHtml(b.body) : existing?.body || '',
      bodyBn: b.bodyBn !== undefined ? sanitizeHtml(b.bodyBn) : existing?.bodyBn || '',
      coverImageUrl: b.coverImageUrl !== undefined ? sanitizeUrl(b.coverImageUrl) : existing?.coverImageUrl || '',
      showInMenu: b.showInMenu !== undefined ? Boolean(b.showInMenu) : existing ? existing.showInMenu : true,
      menuGroup,
      order: b.order !== undefined ? Number(b.order) || 0 : existing?.order || 0,
      isPublished: b.isPublished !== undefined ? Boolean(b.isPublished) : existing ? existing.isPublished : true,
    };
  },
});

// GET /api/website/erp-notices — list recent all-target ERP SchoolNotices to import onto website
router.get('/erp-notices', async (req, res) => {
  try {
    const notices = await SchoolNotice.find({
      school_id: req.schoolId,
      target_type: 'all',
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .select('title message createdAt')
      .lean();
    res.json({ success: true, data: notices });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/website/posts/import-notice/:noticeId — publish an ERP notice to the school website
router.post('/posts/import-notice/:noticeId', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.noticeId)) {
      return res.status(400).json({ success: false, error: 'Invalid notice id' });
    }
    const notice = await SchoolNotice.findOne({
      _id: req.params.noticeId,
      school_id: req.schoolId,
    }).lean();
    if (!notice) {
      return res.status(404).json({ success: false, error: 'ERP notice not found' });
    }

    const existing = await SitePost.findOne({
      school_id: req.schoolId,
      sourceNoticeId: notice._id,
    });
    if (existing) {
      return res.json({ success: true, data: existing, alreadyImported: true });
    }

    const slug = await ensureUniqueModelSlug(SitePost, req.schoolId, notice.title, 'notice');
    const safeMsg = sanitizeHtml(
      notice.message
        .split(/\n+/)
        .map((p) => `<p>${p.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`)
        .join('')
    );

    const post = await SitePost.create({
      school_id: req.schoolId,
      type: 'notice',
      title: notice.title,
      titleBn: notice.title,
      slug,
      summary: notice.message.slice(0, 180),
      summaryBn: notice.message.slice(0, 180),
      body: safeMsg,
      bodyBn: safeMsg,
      authorName: req.user?.name || 'Admin',
      isPublished: true,
      publishedAt: notice.createdAt || new Date(),
      sourceNoticeId: notice._id,
    });

    invalidatePublicSiteCache(req.schoolId);
    res.status(201).json({ success: true, data: post });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/website/erp-teachers — list ERP teachers so admin can import them onto website
router.get('/erp-teachers', async (req, res) => {
  try {
    const teachers = await User.find({
      school_id: req.schoolId,
      role: 'teacher',
      status: { $ne: 'inactive' },
    })
      .select('name designation qualification subjects photoUrl phone email')
      .sort({ name: 1 })
      .lean();
    res.json({ success: true, data: teachers });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
