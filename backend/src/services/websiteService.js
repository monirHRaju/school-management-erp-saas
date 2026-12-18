'use strict';

const mongoose = require('mongoose');
const School = require('../models/School');
const Student = require('../models/Student');
const User = require('../models/User');
const AcademicClass = require('../models/AcademicClass');
const SiteSettings = require('../models/SiteSettings');
const SiteSlide = require('../models/SiteSlide');
const SitePerson = require('../models/SitePerson');
const SitePost = require('../models/SitePost');
const SiteGalleryItem = require('../models/SiteGalleryItem');
const SiteLink = require('../models/SiteLink');
const SitePage = require('../models/SitePage');

const publicSiteCache = new Map();

function getPublicCacheTtlMs() {
  if (process.env.NODE_ENV === 'test') return 0;
  return 15_000;
}

function invalidatePublicSiteCache(slugOrSchoolId) {
  if (!slugOrSchoolId) {
    publicSiteCache.clear();
    return;
  }
  const key = String(slugOrSchoolId).toLowerCase();
  for (const [k, entry] of publicSiteCache.entries()) {
    if (k === key || entry?.schoolId === key) {
      publicSiteCache.delete(k);
    }
  }
}

function makeUrlSlug(title, fallbackPrefix = 'item') {
  const ascii = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60);
  const suffix = Date.now().toString(36).slice(-4);
  return ascii ? `${ascii}-${suffix}` : `${fallbackPrefix}-${Date.now().toString(36)}`;
}

async function ensureUniqueModelSlug(Model, schoolId, rawSlugOrTitle, fallbackPrefix = 'item', excludeId = null) {
  const base = String(rawSlugOrTitle || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 70);
  let candidate = base || `${fallbackPrefix}-${Date.now().toString(36)}`;

  const query = { school_id: schoolId, slug: candidate };
  if (excludeId) query._id = { $ne: excludeId };
  const exists = await Model.exists(query);
  if (!exists) return candidate;

  candidate = makeUrlSlug(base || fallbackPrefix, fallbackPrefix);
  return candidate;
}

/**
 * Ensure a SiteSettings document exists for the school, seeded from School profile.
 */
async function ensureSiteSettings(schoolId) {
  let settings = await SiteSettings.findOne({ school_id: schoolId }).lean();
  if (settings) return settings;

  const school = await School.findById(schoolId)
    .select('name nameBn slug contact address logoUrl')
    .lean();
  if (!school) return null;

  try {
    const created = await SiteSettings.create({
      school_id: schoolId,
      logoUrl: school.logoUrl || '',
      tagline: 'Quality Education for a Brighter Future',
      taglineBn: 'মানসম্মত শিক্ষার নির্ভরযোগ্য প্রতিষ্ঠান',
      contact: {
        address: school.address || '',
        addressBn: school.address || '',
        phones: school.contact ? [school.contact] : [],
        email: '',
      },
      about: {
        title: `About ${school.name}`,
        titleBn: `${school.nameBn || school.name} সম্পর্কে`,
        summary: '',
        summaryBn: '',
      },
      seo: {
        title: school.name,
        description: `Official website of ${school.name}`,
      },
    });
    return created.toObject();
  } catch (err) {
    if (err.code === 11000) {
      return SiteSettings.findOne({ school_id: schoolId }).lean();
    }
    throw err;
  }
}

/**
 * Compute aggregate statistics for the public school website without exposing PII.
 */
async function computePublicStats(schoolId, settings) {
  const oid = new mongoose.Types.ObjectId(schoolId);
  const cfg = settings?.statsConfig || {};
  const autoSync = cfg.autoSyncFromErp !== false;

  const [studentCount, teacherCount, staffCount, classCount, classAgg, classesList] = await Promise.all([
    autoSync ? Student.countDocuments({ school_id: oid, status: 'active' }) : Promise.resolve(0),
    autoSync
      ? User.countDocuments({ school_id: oid, role: 'teacher', status: { $ne: 'inactive' } })
      : Promise.resolve(0),
    autoSync
      ? User.countDocuments({
          school_id: oid,
          role: { $in: ['admin', 'staff', 'accountant'] },
          status: { $ne: 'inactive' },
        })
      : Promise.resolve(0),
    autoSync ? AcademicClass.countDocuments({ school_id: oid, status: 'active' }) : Promise.resolve(0),
    autoSync
      ? Student.aggregate([
          { $match: { school_id: oid, status: 'active', class: { $exists: true, $ne: '' } } },
          { $group: { _id: '$class', count: { $sum: 1 } } },
          { $sort: { _id: 1 } },
        ])
      : Promise.resolve([]),
    autoSync
      ? AcademicClass.find({ school_id: oid, status: 'active' }).sort({ order: 1, name: 1 }).select('name').lean()
      : Promise.resolve([]),
  ]);

  let classWise = [];
  if (Array.isArray(cfg.classWiseStats) && cfg.classWiseStats.length > 0) {
    classWise = cfg.classWiseStats;
  } else if (autoSync) {
    const countMap = new Map(classAgg.map((c) => [c._id, c.count]));
    const orderedNames = classesList.map((c) => c.name);
    for (const row of classAgg) {
      if (!orderedNames.includes(row._id)) orderedNames.push(row._id);
    }
    classWise = orderedNames
      .map((name) => ({ className: name, count: countMap.get(name) || 0 }))
      .filter((c) => c.count > 0 || classesList.some((ac) => ac.name === c.className));
  }

  return {
    totalStudents: cfg.customTotalStudents != null ? cfg.customTotalStudents : studentCount,
    totalTeachers: cfg.customTotalTeachers != null ? cfg.customTotalTeachers : teacherCount,
    totalStaff: cfg.customTotalStaff != null ? cfg.customTotalStaff : staffCount,
    totalClasses: classCount || classWise.length,
    classWise,
  };
}

async function deleteAllSchoolWebsiteData(schoolId) {
  await Promise.all([
    SiteSettings.deleteMany({ school_id: schoolId }),
    SiteSlide.deleteMany({ school_id: schoolId }),
    SitePerson.deleteMany({ school_id: schoolId }),
    SitePost.deleteMany({ school_id: schoolId }),
    SiteGalleryItem.deleteMany({ school_id: schoolId }),
    SiteLink.deleteMany({ school_id: schoolId }),
    SitePage.deleteMany({ school_id: schoolId }),
  ]);
  invalidatePublicSiteCache(schoolId);
}

module.exports = {
  publicSiteCache,
  getPublicCacheTtlMs,
  invalidatePublicSiteCache,
  makeUrlSlug,
  ensureUniqueModelSlug,
  ensureSiteSettings,
  computePublicStats,
  deleteAllSchoolWebsiteData,
};
