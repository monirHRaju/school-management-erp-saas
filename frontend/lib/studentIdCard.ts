// Printable Student ID Card generator (CR80 standard 54mm x 85.6mm & Large 72mm x 114mm).
// Front design: royal-blue/orange/green curved wave header, yellow uppercase school title,
// circular school logo + italic motto, purple ID CARD pill, orange-bordered portrait photo,
// aligned student info rows, and bottom-right curved orange corner with Principal signature.
// Back design: matching theme with school name, logo, address, contact, card validity & terms.

export interface IdCardStudent {
  _id?: string;
  studentId?: string;
  name: string;
  nameBn?: string;
  class?: string;
  section?: string;
  shift?: string;
  group?: string;
  session?: string;
  rollNo?: string;
  dateOfBirth?: string;
  bloodGroup?: string;
  guardianPhone?: string;
  fatherMobile?: string;
  motherMobile?: string;
  whatsappNumber?: string;
  fatherName?: string;
  motherName?: string;
  guardianName?: string;
  address?: string;
  photoUrl?: string;
}

export interface IdCardSchool {
  name?: string;
  nameBn?: string;
  address?: string;
  contact?: string;
  logoUrl?: string;
  email?: string;
  website?: string;
}

export type IdCardLayoutMode = 'front-back-pair' | 'duplex-sheets' | 'front-only' | 'back-only';
export type IdCardSizeMode = 'cr80' | 'large';

export interface IdCardOptions {
  motto?: string;
  cardTitle?: string;
  sessionOverride?: string;
  validUntil?: string;
  principalTitle?: string;
  principalName?: string;
  principalSignatureUrl?: string;
  showStudentId?: boolean;
  showSection?: boolean;
  showGuardianOnBack?: boolean;
  showInstructionsOnBack?: boolean;
  instructions?: string[];
  backHeading?: string;
  layout?: IdCardLayoutMode;
  cardSize?: IdCardSizeMode;
  mirrorBackForDuplex?: boolean;
  showCutMarks?: boolean;
  primaryColor?: string;
  accentOrange?: string;
  accentGreen?: string;
  badgeColor?: string;
  schoolNameColor?: string;
}

export const DEFAULT_ID_CARD_INSTRUCTIONS = [
  'This ID card is non-transferable and property of the institution.',
  'Students must carry this card inside the school campus.',
  'If found, please return to the school office or contact above.',
];

const HEX_RE = /^#[0-9a-fA-F]{3,8}$/;
function safeColor(c: string | undefined, fallback: string): string {
  return c && HEX_RE.test(c.trim()) ? c.trim() : fallback;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmt(v: string | number | undefined | null): string {
  if (v === undefined || v === null) return '—';
  const str = String(v).trim();
  return str === '' ? '—' : str;
}

function formatDob(raw?: string): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

function getMobile(s: IdCardStudent): string {
  return fmt(s.guardianPhone || s.fatherMobile || s.motherMobile || s.whatsappNumber);
}

function schoolTitleSizeMm(name: string, scale: number): number {
  const len = name.trim().length;
  const base = len <= 20 ? 3.25 : len <= 28 ? 2.85 : len <= 36 ? 2.45 : 2.1;
  return Number((base * scale).toFixed(2));
}

function mm(val: number, scale: number): string {
  return `${(val * scale).toFixed(2)}mm`;
}

function renderLogoHtml(school: IdCardSchool, cls: string): string {
  if (school.logoUrl) {
    return `<img src="${escapeHtml(school.logoUrl)}" class="${cls}" alt="School Logo" />`;
  }
  const initial = escapeHtml(((school.name || 'S').trim()[0] || 'S').toUpperCase());
  return `<div class="${cls} logo-fallback">${initial}</div>`;
}

function renderPhotoHtml(s: IdCardStudent): string {
  if (s.photoUrl) {
    return `<img src="${escapeHtml(s.photoUrl)}" class="id-photo" alt="${escapeHtml(s.name)}" />`;
  }
  const initial = escapeHtml(((s.name || '?').trim()[0] || '?').toUpperCase());
  return `<div class="id-photo photo-fallback">${initial}</div>`;
}

export function buildFrontCardHtml(
  s: IdCardStudent,
  school: IdCardSchool,
  opts: IdCardOptions,
  scale = 1
): string {
  const primary = safeColor(opts.primaryColor, '#2114cc');
  const orange = safeColor(opts.accentOrange, '#e86f0c');
  const green = safeColor(opts.accentGreen, '#008f2d');
  const badge = safeColor(opts.badgeColor, '#5b08e8');
  const titleColor = safeColor(opts.schoolNameColor, '#f9e814');

  const schoolName = (school.name || 'School Name').trim().toUpperCase();
  const titleSize = schoolTitleSizeMm(schoolName, scale);
  const motto = opts.motto !== undefined ? opts.motto.trim() : '';
  const cardTitle = (opts.cardTitle || 'ID CARD').trim().toUpperCase();
  const principalTitle = (opts.principalTitle || 'Principal').trim();
  const principalName = (opts.principalName || '').trim();

  const classDisplay =
    opts.showSection && s.section
      ? `${fmt(s.class)} (${s.section.trim()})`
      : fmt(s.class);
  const sessionDisplay = fmt(s.session || opts.sessionOverride);
  const dobDisplay = formatDob(s.dateOfBirth);
  const bloodDisplay = fmt(s.bloodGroup);
  const mobileDisplay = getMobile(s);
  const showStudentId = opts.showStudentId !== false;

  const sigImg = opts.principalSignatureUrl
    ? `<img src="${escapeHtml(opts.principalSignatureUrl)}" class="sig-img" alt="Principal Signature" />`
    : '';

  return `
  <div class="id-card id-front">
    <svg class="wave-bg" viewBox="0 0 300 475" preserveAspectRatio="none" aria-hidden="true">
      <rect x="0" y="0" width="300" height="475" fill="#ffffff" />
      <path d="M 0 0 L 300 0 L 300 116 C 210 86, 100 110, 0 183 Z" fill="${green}" />
      <path d="M 0 0 L 300 0 L 300 98 C 210 68, 100 96, 0 169 Z" fill="${orange}" />
      <path d="M 0 0 L 300 0 L 300 62 C 210 54, 100 84, 0 156 Z" fill="${primary}" />
      <path d="M 0 444 L 135 444 C 205 444, 260 398, 300 355 L 300 475 L 0 475 Z" fill="${orange}" />
    </svg>

    <div class="front-header">
      <div class="school-title" style="color:${titleColor};font-size:${titleSize}mm;">${escapeHtml(schoolName)}</div>
      <div class="logo-motto-row">
        <div class="front-logo-ring">
          ${renderLogoHtml(school, 'front-logo')}
        </div>
        ${motto ? `<div class="front-motto">${escapeHtml(motto)}</div>` : '<div class="front-motto"></div>'}
      </div>
    </div>

    <div class="photo-box" style="border-color:${orange};">
      ${renderPhotoHtml(s)}
    </div>

    <div class="badge-col">
      <div class="id-pill" style="background:${badge};">${escapeHtml(cardTitle)}</div>
      ${showStudentId && s.studentId ? `<div class="student-code">ID: ${escapeHtml(s.studentId)}</div>` : ''}
    </div>

    <div class="front-details">
      <div class="d-row"><span class="d-lbl">Name</span><span class="d-col">:</span><span class="d-val">${escapeHtml(fmt(s.name))}</span></div>
      <div class="d-row"><span class="d-lbl">Class</span><span class="d-col">:</span><span class="d-val">${escapeHtml(classDisplay)}</span></div>
      <div class="d-row"><span class="d-lbl">Roll</span><span class="d-col">:</span><span class="d-val">${escapeHtml(fmt(s.rollNo))}</span></div>
      <div class="d-row"><span class="d-lbl">Session</span><span class="d-col">:</span><span class="d-val">${escapeHtml(sessionDisplay)}</span></div>
      <div class="d-row"><span class="d-lbl">Date Of Birth</span><span class="d-col">:</span><span class="d-val">${escapeHtml(dobDisplay)}</span></div>
      <div class="d-row"><span class="d-lbl">Blood Group</span><span class="d-col">:</span><span class="d-val">${escapeHtml(bloodDisplay)}</span></div>
      <div class="d-row"><span class="d-lbl">Mobile</span><span class="d-col">:</span><span class="d-val">${escapeHtml(mobileDisplay)}</span></div>
    </div>

    <div class="front-sig">
      ${sigImg}
      <div class="sig-line"></div>
      <div class="sig-title">${escapeHtml(principalTitle)}</div>
      ${principalName ? `<div class="sig-name">${escapeHtml(principalName)}</div>` : ''}
    </div>
  </div>`;
}

export function buildBackCardHtml(
  s: IdCardStudent,
  school: IdCardSchool,
  opts: IdCardOptions,
  scale = 1
): string {
  const primary = safeColor(opts.primaryColor, '#2114cc');
  const orange = safeColor(opts.accentOrange, '#e86f0c');
  const green = safeColor(opts.accentGreen, '#008f2d');
  const badge = safeColor(opts.badgeColor, '#5b08e8');
  const titleColor = safeColor(opts.schoolNameColor, '#f9e814');

  const schoolName = (school.name || 'School Name').trim().toUpperCase();
  const backTitleSize = Number((Math.min(schoolTitleSizeMm(schoolName, scale), 2.75 * scale)).toFixed(2));
  const backHeading = (opts.backHeading || 'IF FOUND, PLEASE RETURN TO').trim().toUpperCase();
  const showGuardian = opts.showGuardianOnBack !== false;
  const showInstructions = opts.showInstructionsOnBack !== false;
  const instructions = (opts.instructions && opts.instructions.length > 0
    ? opts.instructions
    : DEFAULT_ID_CARD_INSTRUCTIONS
  ).filter((line) => line.trim() !== '');

  const guardianName = s.fatherName || s.guardianName || '';
  const emergencyPhone = s.guardianPhone || s.fatherMobile || s.motherMobile || s.whatsappNumber || '';
  const footerText =
    school.website?.trim() ||
    (opts.motto && opts.motto.trim()) ||
    (school.contact ? `Helpline: ${school.contact.trim()}` : school.name || '');

  return `
  <div class="id-card id-back">
    <svg class="wave-bg" viewBox="0 0 300 475" preserveAspectRatio="none" aria-hidden="true">
      <rect x="0" y="0" width="300" height="475" fill="#ffffff" />
      <path d="M 0 0 L 300 0 L 300 94 Q 150 116, 0 94 Z" fill="${green}" />
      <path d="M 0 0 L 300 0 L 300 86 Q 150 108, 0 86 Z" fill="${orange}" />
      <path d="M 0 0 L 300 0 L 300 78 Q 150 100, 0 78 Z" fill="${primary}" />
      <path d="M 0 434 Q 150 422, 300 434 L 300 475 L 0 475 Z" fill="${green}" />
      <path d="M 0 440 Q 150 428, 300 440 L 300 475 L 0 475 Z" fill="${orange}" />
    </svg>

    <div class="back-header">
      <div class="back-logo-ring">
        ${renderLogoHtml(school, 'back-logo')}
      </div>
      <div class="back-school-name" style="color:${titleColor};font-size:${backTitleSize}mm;">${escapeHtml(schoolName)}</div>
      ${school.nameBn ? `<div class="back-school-bn">${escapeHtml(school.nameBn)}</div>` : ''}
    </div>

    <div class="back-body">
      <div class="back-pill" style="color:${badge};">${escapeHtml(backHeading)}</div>

      <div class="school-card">
        <div class="sc-name">${escapeHtml(school.name || 'School Name')}</div>
        ${school.address ? `<div class="sc-row"><span class="sc-lbl">Address:</span> ${escapeHtml(school.address)}</div>` : ''}
        ${school.contact ? `<div class="sc-row"><span class="sc-lbl">Contact:</span> <strong>${escapeHtml(school.contact)}</strong></div>` : ''}
        ${school.email ? `<div class="sc-row"><span class="sc-lbl">Email:</span> ${escapeHtml(school.email)}</div>` : ''}
        ${school.website ? `<div class="sc-row"><span class="sc-lbl">Web:</span> ${escapeHtml(school.website)}</div>` : ''}
      </div>

      ${(s.studentId || opts.validUntil || (showGuardian && (guardianName || emergencyPhone || s.address))) ? `
      <div class="back-meta">
        ${(s.studentId || opts.validUntil) ? `
        <div class="bm-pair">
          ${s.studentId ? `<span><strong>ID:</strong> ${escapeHtml(s.studentId)}</span>` : '<span></span>'}
          ${opts.validUntil ? `<span><strong>Valid:</strong> ${escapeHtml(opts.validUntil)}</span>` : ''}
        </div>` : ''}
        ${showGuardian && guardianName ? `<div class="bm-line"><strong>Guardian:</strong> ${escapeHtml(guardianName)}</div>` : ''}
        ${showGuardian && emergencyPhone ? `<div class="bm-line"><strong>Emergency:</strong> ${escapeHtml(emergencyPhone)}</div>` : ''}
        ${showGuardian && s.address ? `<div class="bm-line bm-addr"><strong>Student Addr:</strong> ${escapeHtml(s.address)}</div>` : ''}
      </div>` : ''}

      ${showInstructions && instructions.length > 0 ? `
      <div class="back-terms">
        <div class="bt-head">Instructions</div>
        <ol class="bt-list">
          ${instructions.slice(0, 3).map((line) => `<li>${escapeHtml(line)}</li>`).join('')}
        </ol>
      </div>` : ''}
    </div>

    <div class="back-footer">
      <span>${escapeHtml(footerText)}</span>
    </div>
  </div>`;
}

function buildSharedStyles(scale: number, showCutMarks: boolean): string {
  const w = mm(54, scale);
  const h = mm(85.6, scale);
  const cutOutline = showCutMarks ? '0.25mm dashed #94a3b8' : 'none';

  return `
  .id-card {
    position: relative;
    width: ${w};
    height: ${h};
    overflow: hidden;
    background: #ffffff;
    border-radius: ${mm(2.2, scale)};
    border: ${mm(0.25, scale)} solid #cbd5e1;
    font-family: Georgia, 'Times New Roman', serif;
    color: #111111;
    flex-shrink: 0;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .card-slot {
    padding: ${showCutMarks ? mm(1.2, scale) : '0'};
    border: ${cutOutline};
    border-radius: ${mm(1.5, scale)};
    display: inline-flex;
    align-items: center;
    justify-content: center;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .pair-slot {
    display: inline-flex;
    align-items: center;
    gap: ${mm(2.8, scale)};
    padding: ${showCutMarks ? mm(1.6, scale) : '0'};
    border: ${cutOutline};
    border-radius: ${mm(1.8, scale)};
    position: relative;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .pair-fold {
    width: 0;
    height: ${mm(82, scale)};
    border-left: ${mm(0.25, scale)} dashed #94a3b8;
  }
  .wave-bg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    z-index: 0;
    pointer-events: none;
  }

  /* ── FRONT ── */
  .front-header {
    position: relative;
    z-index: 2;
    padding: ${mm(1.6, scale)} ${mm(1.6, scale)} 0;
  }
  .school-title {
    font-family: 'Arial Narrow', 'Roboto Condensed', 'Segoe UI', Arial, sans-serif;
    font-weight: 900;
    text-align: center;
    line-height: 1.08;
    letter-spacing: ${mm(0.12, scale)};
    text-shadow: 0 ${mm(0.25, scale)} ${mm(0.5, scale)} rgba(0,0,0,0.45);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .logo-motto-row {
    display: flex;
    align-items: flex-start;
    gap: ${mm(1.6, scale)};
    margin-top: ${mm(1.1, scale)};
    padding: 0 ${mm(0.6, scale)};
  }
  .front-logo-ring {
    width: ${mm(13.2, scale)};
    height: ${mm(13.2, scale)};
    border-radius: 50%;
    background: #ffffff;
    border: ${mm(0.4, scale)} solid rgba(255,255,255,0.95);
    box-shadow: 0 ${mm(0.4, scale)} ${mm(1, scale)} rgba(0,0,0,0.22);
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    flex-shrink: 0;
    padding: ${mm(0.4, scale)};
  }
  .front-logo, .back-logo {
    width: 100%;
    height: 100%;
    object-fit: contain;
    border-radius: 50%;
  }
  .logo-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: 'Segoe UI', Arial, sans-serif;
    font-weight: 800;
    font-size: ${mm(6, scale)};
    color: #1e1b4b;
    background: #e0e7ff;
  }
  .front-motto {
    flex: 1;
    color: #ffffff;
    font-family: Georgia, 'Times New Roman', serif;
    font-style: italic;
    font-size: ${mm(2.05, scale)};
    line-height: 1.22;
    text-align: center;
    margin-top: ${mm(0.4, scale)};
    text-shadow: 0 ${mm(0.2, scale)} ${mm(0.4, scale)} rgba(0,0,0,0.35);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .photo-box {
    position: absolute;
    top: ${mm(21.4, scale)};
    right: ${mm(4.5, scale)};
    width: ${mm(20.5, scale)};
    height: ${mm(24.6, scale)};
    border-radius: ${mm(2.5, scale)};
    border: ${mm(0.7, scale)} solid #e86f0c;
    overflow: hidden;
    background: #1d9bf0;
    z-index: 2;
    box-shadow: 0 ${mm(0.4, scale)} ${mm(1.2, scale)} rgba(0,0,0,0.12);
  }
  .id-photo {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .photo-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: 'Segoe UI', Arial, sans-serif;
    font-weight: 800;
    font-size: ${mm(9.5, scale)};
    color: #ffffff;
    background: linear-gradient(180deg, #38bdf8 0%, #0284c7 100%);
  }
  .badge-col {
    position: absolute;
    top: ${mm(34.6, scale)};
    left: ${mm(2.2, scale)};
    width: ${mm(25, scale)};
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: ${mm(1.1, scale)};
  }
  .id-pill {
    color: #ffffff;
    border-radius: ${mm(1.6, scale)};
    padding: ${mm(0.95, scale)} ${mm(2.8, scale)};
    font-family: Georgia, 'Times New Roman', serif;
    font-weight: 800;
    font-size: ${mm(3.0, scale)};
    letter-spacing: ${mm(0.3, scale)};
    line-height: 1;
    box-shadow: 0 ${mm(0.3, scale)} ${mm(0.8, scale)} rgba(0,0,0,0.18);
  }
  .student-code {
    font-family: 'Courier New', monospace;
    font-size: ${mm(2.0, scale)};
    font-weight: 700;
    color: #1e1b4b;
    padding-left: ${mm(0.4, scale)};
  }
  .front-details {
    position: absolute;
    top: ${mm(47.4, scale)};
    left: ${mm(2.4, scale)};
    right: ${mm(2.4, scale)};
    z-index: 2;
    display: flex;
    flex-direction: column;
    gap: ${mm(0.75, scale)};
  }
  .d-row {
    display: flex;
    align-items: baseline;
    font-size: ${mm(2.3, scale)};
    line-height: 1.24;
    font-weight: 700;
    color: #111111;
  }
  .d-lbl {
    width: ${mm(17.4, scale)};
    flex-shrink: 0;
  }
  .d-col {
    width: ${mm(1.9, scale)};
    flex-shrink: 0;
    text-align: center;
  }
  .d-val {
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .front-sig {
    position: absolute;
    bottom: ${mm(0.8, scale)};
    right: ${mm(1.8, scale)};
    width: ${mm(15.2, scale)};
    z-index: 3;
    text-align: center;
  }
  .sig-img {
    max-height: ${mm(5.4, scale)};
    max-width: ${mm(14, scale)};
    object-fit: contain;
    display: block;
    margin: 0 auto ${mm(0.25, scale)};
  }
  .sig-line {
    border-top: ${mm(0.32, scale)} solid #111111;
    width: 100%;
    margin-bottom: ${mm(0.35, scale)};
  }
  .sig-title {
    font-family: Georgia, 'Times New Roman', serif;
    font-weight: 800;
    font-size: ${mm(2.15, scale)};
    line-height: 1.05;
    color: #111111;
  }
  .sig-name {
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: ${mm(1.5, scale)};
    font-weight: 600;
    color: #111111;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* ── BACK ── */
  .back-header {
    position: relative;
    z-index: 2;
    padding: ${mm(1.5, scale)} ${mm(2, scale)} 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }
  .back-logo-ring {
    width: ${mm(8.8, scale)};
    height: ${mm(8.8, scale)};
    border-radius: 50%;
    background: #ffffff;
    border: ${mm(0.35, scale)} solid rgba(255,255,255,0.95);
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    padding: ${mm(0.3, scale)};
    margin-bottom: ${mm(0.6, scale)};
    box-shadow: 0 ${mm(0.3, scale)} ${mm(0.8, scale)} rgba(0,0,0,0.2);
  }
  .back-school-name {
    font-family: 'Arial Narrow', 'Segoe UI', Arial, sans-serif;
    font-weight: 900;
    line-height: 1.08;
    width: 100%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    text-shadow: 0 ${mm(0.2, scale)} ${mm(0.4, scale)} rgba(0,0,0,0.4);
  }
  .back-school-bn {
    font-family: 'SolaimanLipi', 'Kalpurush', 'Noto Sans Bengali', 'Segoe UI', sans-serif;
    font-size: ${mm(1.85, scale)};
    font-weight: 600;
    color: #ffffff;
    line-height: 1.15;
    margin-top: ${mm(0.2, scale)};
    max-width: 100%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .back-body {
    position: relative;
    z-index: 2;
    padding: ${mm(3.4, scale)} ${mm(2.6, scale)} ${mm(7.5, scale)};
    display: flex;
    flex-direction: column;
    gap: ${mm(1.8, scale)};
    font-family: 'Segoe UI', Arial, sans-serif;
  }
  .back-pill {
    text-align: center;
    font-size: ${mm(2.05, scale)};
    font-weight: 800;
    letter-spacing: ${mm(0.2, scale)};
  }
  .school-card {
    background: #f8fafc;
    border: ${mm(0.25, scale)} solid #cbd5e1;
    border-radius: ${mm(1.6, scale)};
    padding: ${mm(1.7, scale)} ${mm(2, scale)};
    text-align: center;
    display: flex;
    flex-direction: column;
    gap: ${mm(0.7, scale)};
  }
  .sc-name {
    font-size: ${mm(2.35, scale)};
    font-weight: 800;
    color: #0f172a;
    line-height: 1.15;
  }
  .sc-row {
    font-size: ${mm(1.9, scale)};
    color: #334155;
    line-height: 1.28;
    word-break: break-word;
  }
  .sc-lbl {
    font-weight: 700;
    color: #0f172a;
  }
  .back-meta {
    border: ${mm(0.22, scale)} solid #e2e8f0;
    border-radius: ${mm(1.4, scale)};
    padding: ${mm(1.4, scale)} ${mm(1.8, scale)};
    display: flex;
    flex-direction: column;
    gap: ${mm(0.55, scale)};
    font-size: ${mm(1.85, scale)};
    color: #1e293b;
    line-height: 1.25;
  }
  .bm-pair {
    display: flex;
    justify-content: space-between;
    gap: ${mm(1.5, scale)};
  }
  .bm-line {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .bm-line.bm-addr {
    white-space: normal;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }
  .back-terms {
    padding: ${mm(0.5, scale)} ${mm(0.4, scale)} 0;
  }
  .bt-head {
    font-size: ${mm(1.85, scale)};
    font-weight: 800;
    text-transform: uppercase;
    color: #0f172a;
    margin-bottom: ${mm(0.5, scale)};
    letter-spacing: ${mm(0.15, scale)};
  }
  .bt-list {
    margin: 0;
    padding-left: ${mm(3.1, scale)};
    font-size: ${mm(1.7, scale)};
    color: #475569;
    line-height: 1.3;
  }
  .bt-list li + li {
    margin-top: ${mm(0.4, scale)};
  }
  .back-footer {
    position: absolute;
    bottom: ${mm(1.1, scale)};
    left: ${mm(2.2, scale)};
    right: ${mm(2.2, scale)};
    z-index: 2;
    text-align: center;
    color: #ffffff;
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: ${mm(1.75, scale)};
    font-weight: 700;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    text-shadow: 0 ${mm(0.15, scale)} ${mm(0.3, scale)} rgba(0,0,0,0.25);
  }`;
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export function buildStudentIdCardPreviewHTML(
  student: IdCardStudent,
  school: IdCardSchool,
  opts: IdCardOptions
): string {
  const scale = 0.92;
  const front = buildFrontCardHtml(student, school, opts, scale);
  const back = buildBackCardHtml(student, school, opts, scale);

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 10px 6px;
    background: transparent;
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: center;
    gap: 12px;
    font-family: 'Segoe UI', Arial, sans-serif;
  }
  .preview-wrap {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
  }
  .preview-tag {
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #64748b;
  }
  .id-card {
    box-shadow: 0 8px 20px rgba(15, 23, 42, 0.14);
  }
  ${buildSharedStyles(scale, false)}
</style>
</head>
<body>
  <div class="preview-wrap">
    <div class="preview-tag">Front Side</div>
    ${front}
  </div>
  <div class="preview-wrap">
    <div class="preview-tag">Back Side</div>
    ${back}
  </div>
</body>
</html>`;
}

export function buildStudentIdCardHTML(
  students: IdCardStudent[],
  school: IdCardSchool,
  opts: IdCardOptions
): string {
  const layout: IdCardLayoutMode = opts.layout || 'front-back-pair';
  const cardSize: IdCardSizeMode = opts.cardSize || 'cr80';
  const scale = cardSize === 'large' ? 1.32 : 1;
  const showCutMarks = opts.showCutMarks !== false;
  const mirrorBack = opts.mirrorBackForDuplex !== false;

  const isLandscape = layout === 'front-back-pair' && cardSize === 'cr80';
  const pageSizeCss = isLandscape ? 'A4 landscape' : 'A4 portrait';

  let pagesHtml = '';

  if (layout === 'front-back-pair') {
    const perPage = cardSize === 'large' ? 2 : 4;
    const pages = chunk(students, perPage);
    pagesHtml = pages
      .map((group) => {
        const items = group
          .map(
            (s) => `
            <div class="pair-slot">
              ${buildFrontCardHtml(s, school, opts, scale)}
              <div class="pair-fold" title="Fold / Cut line"></div>
              ${buildBackCardHtml(s, school, opts, scale)}
            </div>`
          )
          .join('\n');
        return `<section class="print-page ${cardSize === 'large' ? 'grid-1col' : 'grid-2col'}">${items}</section>`;
      })
      .join('\n');
  } else if (layout === 'duplex-sheets') {
    const cols = cardSize === 'large' ? 2 : 3;
    const perPage = cardSize === 'large' ? 4 : 9;
    const pages = chunk(students, perPage);

    pagesHtml = pages
      .map((group) => {
        const frontCards = group
          .map((s) => `<div class="card-slot">${buildFrontCardHtml(s, school, opts, scale)}</div>`)
          .join('\n');

        // Reorder each row right-to-left (with empty spacers for partial last row) so duplex back aligns with front
        const rows = chunk(group, cols);
        const backCells: string[] = [];
        for (const row of rows) {
          const padded: (IdCardStudent | null)[] = [...row];
          while (padded.length < cols) padded.push(null);
          const ordered = mirrorBack ? padded.reverse() : padded;
          for (const cell of ordered) {
            if (cell) {
              backCells.push(`<div class="card-slot">${buildBackCardHtml(cell, school, opts, scale)}</div>`);
            } else {
              backCells.push(`<div class="card-slot empty-slot"><div class="id-card" style="opacity:0;border:none;"></div></div>`);
            }
          }
        }

        const gridCls = cols === 2 ? 'grid-2col' : 'grid-3col';
        return `
          <section class="print-page ${gridCls}">${frontCards}</section>
          <section class="print-page ${gridCls}">${backCells.join('\n')}</section>`;
      })
      .join('\n');
  } else {
    const cols = cardSize === 'large' ? 2 : 3;
    const perPage = cardSize === 'large' ? 4 : 9;
    const pages = chunk(students, perPage);
    const gridCls = cols === 2 ? 'grid-2col' : 'grid-3col';

    pagesHtml = pages
      .map((group) => {
        const cards = group
          .map((s) => {
            const inner =
              layout === 'back-only'
                ? buildBackCardHtml(s, school, opts, scale)
                : buildFrontCardHtml(s, school, opts, scale);
            return `<div class="card-slot">${inner}</div>`;
          })
          .join('\n');
        return `<section class="print-page ${gridCls}">${cards}</section>`;
      })
      .join('\n');
  }

  const titleStr = `Student ID Cards — ${school.name || 'School'}`;

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(titleStr)}</title>
<style>
  @page { size: ${pageSizeCss}; margin: 7mm; }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
    color-adjust: exact !important;
  }
  html, body {
    margin: 0;
    padding: 0;
    background: #f1f5f9;
    color: #111;
    font-family: 'Segoe UI', Arial, sans-serif;
  }
  .toolbar {
    position: fixed;
    top: 10px;
    right: 12px;
    display: flex;
    gap: 8px;
    z-index: 50;
    background: rgba(255,255,255,0.94);
    padding: 6px 10px;
    border-radius: 8px;
    box-shadow: 0 4px 14px rgba(0,0,0,0.12);
  }
  .toolbar button {
    padding: 6px 14px;
    border: 1px solid #cbd5e1;
    background: #fff;
    color: #0f172a;
    cursor: pointer;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 600;
  }
  .toolbar button.primary {
    background: #2114cc;
    color: #fff;
    border-color: #2114cc;
  }
  .sheet {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12mm;
    padding: 12mm 0;
  }
  .print-page {
    background: #ffffff;
    padding: 4mm;
    display: grid;
    gap: ${mm(3.5, scale)};
    justify-content: center;
    align-content: start;
    page-break-after: always;
    break-after: page;
    box-shadow: 0 2px 12px rgba(15, 23, 42, 0.08);
  }
  .print-page:last-child {
    page-break-after: auto;
    break-after: auto;
  }
  .grid-1col { grid-template-columns: max-content; }
  .grid-2col { grid-template-columns: repeat(2, max-content); }
  .grid-3col { grid-template-columns: repeat(3, max-content); }
  .empty-slot { border-color: transparent !important; }

  ${buildSharedStyles(scale, showCutMarks)}

  @media print {
    html, body { background: #ffffff; }
    .no-print { display: none !important; }
    .sheet { padding: 0; gap: 0; display: block; }
    .print-page {
      padding: 0;
      box-shadow: none;
      margin: 0 auto;
    }
  }
</style>
</head>
<body>
  <div class="toolbar no-print">
    <button onclick="window.print()" class="primary">Print / Save as PDF</button>
    <button onclick="window.close()">Close</button>
  </div>
  <main class="sheet">
    ${pagesHtml}
  </main>
</body>
</html>`;
}

export function openStudentIdCardWindow(
  students: IdCardStudent[],
  school: IdCardSchool,
  opts: IdCardOptions
): boolean {
  const html = buildStudentIdCardHTML(students, school, opts);
  const win = window.open('', '_blank');
  if (!win) {
    return false;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  setTimeout(() => {
    try {
      win.focus();
      win.print();
    } catch {
      /* ignore */
    }
  }, 450);
  return true;
}
