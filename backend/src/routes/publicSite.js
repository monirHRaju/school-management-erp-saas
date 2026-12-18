'use strict';

const express = require('express');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const School = require('../models/School');
const SiteSettings = require('../models/SiteSettings');
const SiteSlide = require('../models/SiteSlide');
const SitePerson = require('../models/SitePerson');
const SitePost = require('../models/SitePost');
const SiteGalleryItem = require('../models/SiteGalleryItem');
const SiteLink = require('../models/SiteLink');
const SitePage = require('../models/SitePage');
const { getTenantEntitlements } = require('../services/entitlements');
const { RESERVED_SUBDOMAINS } = require('../utils/reservedSlugs');
const {
  publicSiteCache,
  getPublicCacheTtlMs,
  ensureSiteSettings,
  computePublicStats,
} = require('../services/websiteService');

const router = express.Router();

const publicLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => process.env.NODE_ENV === 'test' && !req.headers['x-test-rate-limit'],
  message: { success: false, error: 'Too many requests, please try again shortly.' },
});

router.use(publicLimiter);

function hasValidPreviewToken(req, schoolId) {
  const raw =
    req.query.previewToken ||
    (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : '');
  if (!raw) return false;
  try {
    const decoded = jwt.verify(raw, process.env.JWT_SECRET);
    return decoded && String(decoded.schoolId) === String(schoolId);
  } catch {
    return false;
  }
}

/**
 * Resolve tenant by slug and enforce website entitlement & publish state.
 */
async function resolvePublicSite(req, res, next) {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    if (!slug || RESERVED_SUBDOMAINS.has(slug)) {
      return res.status(404).json({
        success: false,
        code: 'SITE_NOT_AVAILABLE',
        error: 'School website not found',
      });
    }

    const school = await School.findOne({ slug })
      .select('name nameBn slug logoUrl contact address')
      .lean();
    if (!school) {
      return res.status(404).json({
        success: false,
        code: 'SITE_NOT_AVAILABLE',
        error: 'School website not found',
      });
    }

    const ent = await getTenantEntitlements(school._id);
    if (!ent || ent.isSuspended || !ent.features?.website) {
      return res.status(404).json({
        success: false,
        code: 'SITE_NOT_AVAILABLE',
        error: 'This school website is not available',
      });
    }

    const settings = await ensureSiteSettings(school._id);
    const isPreview = hasValidPreviewToken(req, school._id);

    if (!settings?.isPublished && !isPreview) {
      return res.status(404).json({
        success: false,
        code: 'SITE_UNPUBLISHED',
        error: 'This school website is not published yet',
      });
    }

    req.publicSchool = school;
    req.publicSettings = settings;
    req.isSitePreview = isPreview;
    return next();
  } catch (err) {
    return next(err);
  }
}

function projectPublicSettings(settings, school) {
  return {
    isPublished: Boolean(settings.isPublished),
    template: settings.template || 'modern-academic',
    primaryColor: settings.primaryColor || '#0f766e',
    accentColor: settings.accentColor || '#d97706',
    defaultLanguage: settings.defaultLanguage || 'bn',
    tagline: settings.tagline || '',
    taglineBn: settings.taglineBn || '',
    logoUrl: settings.logoUrl || school.logoUrl || '',
    faviconUrl: settings.faviconUrl || '',
    topbarNotice: settings.topbarNotice || { enabled: false, text: '', textBn: '', link: '' },
    instituteCodes: settings.instituteCodes || {},
    about: settings.about || {},
    contact: settings.contact || {},
    social: settings.social || {},
    seo: settings.seo || {},
    sections: [...(settings.sections || [])].sort((a, b) => (a.order || 0) - (b.order || 0)),
    footerText: settings.footerText || '',
    footerTextBn: settings.footerTextBn || '',
  };
}

// GET /api/public/site/:slug — full homepage payload
router.get('/:slug', resolvePublicSite, async (req, res) => {
  try {
    const school = req.publicSchool;
    const settings = req.publicSettings;
    const ttl = getPublicCacheTtlMs();
    const cacheKey = `${school.slug}:home`;

    if (ttl > 0 && !req.isSitePreview) {
      const cached = publicSiteCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return res.json(cached.payload);
      }
    }

    const sid = school._id;
    const [slides, people, notices, newsAndEvents, gallery, links, menuPages, stats] = await Promise.all([
      SiteSlide.find({ school_id: sid, isActive: true })
        .sort({ order: 1, createdAt: -1 })
        .limit(8)
        .select('imageUrl title titleBn subtitle subtitleBn ctaLabel ctaUrl order')
        .lean(),
      SitePerson.find({ school_id: sid, isActive: true })
        .sort({ order: 1, createdAt: 1 })
        .select(
          'type name nameBn designation designationBn photoUrl message messageBn qualification department tenure className roll achievement social'
        )
        .lean(),
      SitePost.find({ school_id: sid, isPublished: true, type: 'notice' })
        .sort({ isPinned: -1, publishedAt: -1 })
        .limit(8)
        .select('type title titleBn slug summary summaryBn attachmentUrl attachmentName isPinned publishedAt')
        .lean(),
      SitePost.find({ school_id: sid, isPublished: true, type: { $in: ['news', 'event'] } })
        .sort({ isPinned: -1, publishedAt: -1 })
        .limit(6)
        .select('type title titleBn slug summary summaryBn coverImageUrl authorName publishedAt')
        .lean(),
      SiteGalleryItem.find({ school_id: sid, isActive: true })
        .sort({ order: 1, createdAt: -1 })
        .limit(9)
        .select('mediaType album title titleBn caption captionBn imageUrl videoUrl')
        .lean(),
      SiteLink.find({ school_id: sid, isActive: true })
        .sort({ order: 1, createdAt: 1 })
        .select('group label labelBn url openInNewTab')
        .lean(),
      SitePage.find({ school_id: sid, isPublished: true, showInMenu: true })
        .sort({ order: 1, createdAt: 1 })
        .select('title titleBn slug menuGroup order')
        .lean(),
      computePublicStats(sid, settings),
    ]);

    const groupedPeople = {
      headMessages: people.filter((p) => p.type === 'headMessage' || p.type === 'chairmanMessage'),
      teachers: people.filter((p) => p.type === 'teacher'),
      committee: people.filter((p) => p.type === 'committee'),
      staff: people.filter((p) => p.type === 'staff'),
      topStudents: people.filter((p) => p.type === 'topStudent'),
    };

    const groupedLinks = {
      important: links.filter((l) => l.group === 'important'),
      useful: links.filter((l) => l.group === 'useful'),
      footer: links.filter((l) => l.group === 'footer'),
    };

    const payload = {
      success: true,
      data: {
        school: {
          name: school.name,
          nameBn: school.nameBn || '',
          slug: school.slug,
          logoUrl: settings.logoUrl || school.logoUrl || '',
          contact: school.contact || '',
          address: school.address || '',
        },
        settings: projectPublicSettings(settings, school),
        slides,
        people: groupedPeople,
        notices,
        news: newsAndEvents,
        gallery,
        links: groupedLinks,
        menuPages,
        stats,
      },
    };

    if (ttl > 0 && !req.isSitePreview) {
      publicSiteCache.set(cacheKey, {
        schoolId: String(sid),
        payload,
        expiresAt: Date.now() + ttl,
      });
    }

    res.json(payload);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/public/site/:slug/posts — paginated notices/news/events
router.get('/:slug/posts', resolvePublicSite, async (req, res) => {
  try {
    const { type, page = 1, limit = 12 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 12));

    const filter = { school_id: req.publicSchool._id, isPublished: true };
    if (type && SitePost.POST_TYPES.includes(type)) {
      filter.type = type;
    }

    const [total, items] = await Promise.all([
      SitePost.countDocuments(filter),
      SitePost.find(filter)
        .sort({ isPinned: -1, publishedAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .select('type title titleBn slug summary summaryBn coverImageUrl attachmentUrl attachmentName authorName isPinned publishedAt')
        .lean(),
    ]);

    res.json({
      success: true,
      data: items,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/public/site/:slug/posts/:postSlug — single post detail
router.get('/:slug/posts/:postSlug', resolvePublicSite, async (req, res) => {
  try {
    const post = await SitePost.findOne({
      school_id: req.publicSchool._id,
      slug: String(req.params.postSlug).toLowerCase(),
      isPublished: true,
    })
      .select('type title titleBn slug summary summaryBn body bodyBn coverImageUrl attachmentUrl attachmentName authorName isPinned publishedAt')
      .lean();
    if (!post) {
      return res.status(404).json({ success: false, error: 'Post not found' });
    }
    res.json({ success: true, data: post });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/public/site/:slug/pages/:pageSlug — custom page detail
router.get('/:slug/pages/:pageSlug', resolvePublicSite, async (req, res) => {
  try {
    const page = await SitePage.findOne({
      school_id: req.publicSchool._id,
      slug: String(req.params.pageSlug).toLowerCase(),
      isPublished: true,
    })
      .select('title titleBn slug body bodyBn coverImageUrl menuGroup')
      .lean();
    if (!page) {
      return res.status(404).json({ success: false, error: 'Page not found' });
    }
    res.json({ success: true, data: page });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/public/site/:slug/people — full directory by type
router.get('/:slug/people', resolvePublicSite, async (req, res) => {
  try {
    const { type } = req.query;
    const filter = { school_id: req.publicSchool._id, isActive: true };
    if (type && SitePerson.PERSON_TYPES.includes(type)) {
      filter.type = type;
    }
    const people = await SitePerson.find(filter)
      .sort({ order: 1, createdAt: 1 })
      .select(
        'type name nameBn designation designationBn photoUrl message messageBn qualification department tenure className roll achievement social'
      )
      .lean();
    res.json({ success: true, data: people });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/public/site/:slug/gallery — full photo & video gallery
router.get('/:slug/gallery', resolvePublicSite, async (req, res) => {
  try {
    const { mediaType, album } = req.query;
    const filter = { school_id: req.publicSchool._id, isActive: true };
    if (mediaType && ['photo', 'video'].includes(mediaType)) filter.mediaType = mediaType;
    if (album) filter.album = String(album);
    const items = await SiteGalleryItem.find(filter)
      .sort({ order: 1, createdAt: -1 })
      .select('mediaType album title titleBn caption captionBn imageUrl videoUrl')
      .lean();
    res.json({ success: true, data: items });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
