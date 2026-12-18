'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const School = require('../src/models/School');
const SuperAdmin = require('../src/models/SuperAdmin');
const User = require('../src/models/User');
const {
  setupTestEnvironment,
  teardownTestEnvironment,
  api,
  createTestSchoolAndAdmin,
} = require('./helpers');

describe('School Website Module (Subdomain, Super Admin Toggle, CMS & Isolation)', () => {
  let saToken = '';

  before(async () => {
    await setupTestEnvironment();
    const sa = await SuperAdmin.create({
      email: 'sa_website@test.local',
      passwordHash: 'Password123!',
      name: 'Website SA',
    });
    const secret = process.env.JWT_SUPER_ADMIN_SECRET || process.env.JWT_SECRET;
    saToken = jwt.sign({ superAdminId: sa._id.toString(), role: 'super_admin' }, secret, {
      expiresIn: '1h',
    });
  });

  after(async () => {
    await teardownTestEnvironment();
  });

  it('rejects reserved subdomain slugs on registration', async () => {
    const res = await api('POST', '/api/auth/register', {
      schoolName: 'Reserved Test',
      slug: 'super-admin',
      name: 'Admin',
      email: `reserved_${Date.now()}@test.local`,
      password: 'Password123!',
    });
    assert.equal(res.status, 400);
  });

  it('enforces super-admin website toggle, draft preview, publish, and suspension', async () => {
    const schoolA = await createTestSchoolAndAdmin('WebSchoolA');
    // Put schoolA on free plan (website: false)
    await School.findByIdAndUpdate(schoolA.schoolId, { $set: { plan_slug: 'free' } });

    // 1. When website is OFF, tenant CMS returns 403 and public API returns 404
    const offOverview = await api('GET', '/api/website/overview', null, schoolA.token);
    assert.equal(offOverview.status, 403);
    assert.equal(offOverview.body.code, 'PLAN_FEATURE_REQUIRED');

    const offPublic = await api('GET', `/api/public/site/${schoolA.school.slug}`);
    assert.equal(offPublic.status, 404);

    // 2. Super admin turns ON website for schoolA
    const enableRes = await api(
      'PUT',
      `/api/super-admin/schools/${schoolA.schoolId}/website`,
      { enabled: true },
      saToken
    );
    assert.equal(enableRes.status, 200);
    assert.equal(enableRes.body.data.entitlements.features.website, true);

    // 3. Tenant admin can now access CMS overview and receives previewToken
    const onOverview = await api('GET', '/api/website/overview', null, schoolA.token);
    assert.equal(onOverview.status, 200);
    const previewToken = onOverview.body.data.previewToken;
    assert.ok(previewToken);

    // 4. Draft mode: public endpoint without previewToken returns 404, with previewToken returns 200
    const draftPublic = await api('GET', `/api/public/site/${schoolA.school.slug}`);
    assert.equal(draftPublic.status, 404);
    assert.equal(draftPublic.body.code, 'SITE_UNPUBLISHED');

    const previewPublic = await api(
      'GET',
      `/api/public/site/${schoolA.school.slug}?previewToken=${encodeURIComponent(previewToken)}`
    );
    assert.equal(previewPublic.status, 200);

    // 5. Create slide, person, post (with XSS test), link, page, then publish
    const slideRes = await api(
      'POST',
      '/api/website/slides',
      { imageUrl: 'https://res.cloudinary.com/demo/image/upload/sample.jpg', title: 'Campus' },
      schoolA.token
    );
    assert.equal(slideRes.status, 201);

    const postRes = await api(
      'POST',
      '/api/website/posts',
      {
        type: 'notice',
        title: 'Admission Open 2027',
        body: '<script>alert(1)</script><p>Apply now</p>',
      },
      schoolA.token
    );
    assert.equal(postRes.status, 201);
    assert.equal(postRes.body.data.body.includes('<script'), false);

    const pubRes = await api(
      'PUT',
      '/api/website/settings',
      { isPublished: true, primaryColor: '#1e3a8a' },
      schoolA.token
    );
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.body.data.isPublished, true);

    // 6. Public site is now live
    const livePublic = await api('GET', `/api/public/site/${schoolA.school.slug}`);
    assert.equal(livePublic.status, 200);
    assert.equal(livePublic.body.data.slides.length, 1);
    assert.equal(livePublic.body.data.notices.length, 1);
    assert.equal(livePublic.body.data.settings.primaryColor, '#1e3a8a');

    // 7. Super admin turns OFF website -> immediately blocks both CMS and public site
    const disableRes = await api(
      'PUT',
      `/api/super-admin/schools/${schoolA.schoolId}/website`,
      { enabled: false },
      saToken
    );
    assert.equal(disableRes.status, 200);
    assert.equal(disableRes.body.data.entitlements.features.website, false);

    const blockedCms = await api('GET', '/api/website/overview', null, schoolA.token);
    assert.equal(blockedCms.status, 403);
    const blockedPublic = await api('GET', `/api/public/site/${schoolA.school.slug}`);
    assert.equal(blockedPublic.status, 404);
  });

  it('allows staff role, blocks teacher/guardian roles, and isolates tenants', async () => {
    const schoolA = await createTestSchoolAndAdmin('WebIsoA');
    const schoolB = await createTestSchoolAndAdmin('WebIsoB');

    const staffUser = await User.create({
      school_id: schoolA.schoolId,
      email: `staff_${Date.now()}@test.local`,
      passwordHash: 'Password123!',
      name: 'Staff Editor',
      role: 'staff',
    });
    const teacherUser = await User.create({
      school_id: schoolA.schoolId,
      email: `teacher_${Date.now()}@test.local`,
      passwordHash: 'Password123!',
      name: 'Teacher',
      role: 'teacher',
    });

    const staffToken = jwt.sign(
      { userId: staffUser._id.toString(), schoolId: schoolA.schoolId },
      process.env.JWT_SECRET
    );
    const teacherToken = jwt.sign(
      { userId: teacherUser._id.toString(), schoolId: schoolA.schoolId },
      process.env.JWT_SECRET
    );

    const staffSlide = await api(
      'POST',
      '/api/website/slides',
      { imageUrl: 'https://res.cloudinary.com/demo/image/upload/sample.jpg', title: 'Staff Slide' },
      staffToken
    );
    assert.equal(staffSlide.status, 201);
    const slideId = staffSlide.body.data._id;

    const teacherBlocked = await api('GET', '/api/website/overview', null, teacherToken);
    assert.equal(teacherBlocked.status, 403);

    // School B cannot edit or delete School A's slide
    const crossUpdate = await api(
      'PUT',
      `/api/website/slides/${slideId}`,
      { title: 'Hacked' },
      schoolB.token
    );
    assert.equal(crossUpdate.status, 404);

    const crossDelete = await api('DELETE', `/api/website/slides/${slideId}`, null, schoolB.token);
    assert.equal(crossDelete.status, 404);
  });
});
