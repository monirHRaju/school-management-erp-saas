'use strict';

const Exam = require('../models/Exam');
const ExamResult = require('../models/ExamResult');
const ResultSettings = require('../models/ResultSettings');

function assignTieAwareRanks(rows) {
  rows.sort((a, b) => (Number(Boolean(a.hasFail)) - Number(Boolean(b.hasFail))) || (b.total - a.total));
  rows.forEach((r, i) => {
    if (
      i > 0 &&
      r.total === rows[i - 1].total &&
      Boolean(r.hasFail) === Boolean(rows[i - 1].hasFail)
    ) {
      r.rank = rows[i - 1].rank;
    } else {
      r.rank = i + 1;
    }
  });
}

async function computeExamWiseResults({ schoolId, session, cls, section, examId }) {
  const filter = { school_id: schoolId };
  if (session) filter.session = session;
  if (cls) filter.class = cls;
  if (section) filter.section = section;
  if (examId) filter.exam_id = examId;

  const results = await ExamResult.find(filter)
    .populate('student_id', 'name rollNo studentId photoUrl session class');

  const studentMap = {};
  for (const r of results) {
    const sid = r.student_id?._id?.toString();
    if (!sid) continue;
    if (!studentMap[sid]) {
      studentMap[sid] = {
        student: r.student_id,
        total: 0,
        gradePoints: [],
        hasFail: false,
      };
    }
    studentMap[sid].total += r.totalMark;
    studentMap[sid].gradePoints.push(r.gradePoint);
    if (r.isFail) studentMap[sid].hasFail = true;
  }

  const rows = Object.values(studentMap).map((s) => ({
    student: s.student,
    total: s.total,
    gpa:
      s.hasFail || !s.gradePoints.length
        ? '0.00'
        : (s.gradePoints.reduce((a, b) => a + b, 0) / s.gradePoints.length).toFixed(2),
    hasFail: s.hasFail,
    result: s.hasFail ? 'FAIL' : 'PASS',
  }));

  assignTieAwareRanks(rows);
  const highest = rows.length ? Math.max(...rows.map((r) => r.total)) : 0;
  rows.forEach((r) => {
    r.highestMark = highest;
  });

  return { rows };
}

async function computeAnnualResults({ schoolId, session, cls, section }) {
  const filter = { school_id: schoolId };
  if (session) filter.session = session;
  if (cls) filter.class = cls;
  if (section) filter.section = section;

  const settings = await ResultSettings.findOne({ school_id: schoolId });
  const method = settings?.finalResultMethod || 'average_all';
  const finalExamName = settings?.finalExamName || 'Final';

  const examFilter = { school_id: schoolId };
  if (session) examFilter.session = session;
  if (cls) examFilter.class = cls;
  const exams = await Exam.find(examFilter);
  const examMap = {};
  for (const e of exams) examMap[e._id.toString()] = e;

  const results = await ExamResult.find(filter)
    .populate('student_id', 'name rollNo studentId photoUrl session class');

  const studentMap = {};
  for (const r of results) {
    const sid = r.student_id?._id?.toString();
    if (!sid) continue;
    if (!studentMap[sid]) {
      studentMap[sid] = { student: r.student_id, examSubjects: {}, hasFail: false };
    }
    const examId = r.exam_id.toString();
    const exam = examMap[examId];
    if (!exam) continue;
    if (!studentMap[sid].examSubjects[examId]) {
      studentMap[sid].examSubjects[examId] = { examName: exam.name, subjects: [] };
    }
    studentMap[sid].examSubjects[examId].subjects.push({
      subject: r.subject,
      totalMark: r.totalMark,
      gradePoint: r.gradePoint,
      isFail: r.isFail,
    });
    if (r.isFail) studentMap[sid].hasFail = true;
  }

  const rows = Object.values(studentMap).map((s) => {
    let examList = Object.values(s.examSubjects);

    if (method === 'final_only') {
      examList = examList.filter((e) => e.examName === finalExamName);
    }

    const allSubjects = examList.flatMap((e) => e.subjects);
    const hasFail = allSubjects.length ? allSubjects.some((sub) => sub.isFail) : s.hasFail;

    let gpa = '0.00';
    const total = allSubjects.reduce((acc, sub) => acc + sub.totalMark, 0);

    if (!hasFail && allSubjects.length > 0) {
      if (method === 'weighted' && settings?.examWeights?.length) {
        const weightMap = new Map(settings.examWeights.map((w) => [w.examName, Number(w.weight) || 0]));
        let weightedGpaSum = 0;
        let totalWeight = 0;
        for (const ex of examList) {
          const w = weightMap.get(ex.examName) || 0;
          if (w > 0 && ex.subjects.length > 0) {
            const exGpa = ex.subjects.reduce((a, b) => a + b.gradePoint, 0) / ex.subjects.length;
            weightedGpaSum += exGpa * w;
            totalWeight += w;
          }
        }
        gpa = totalWeight > 0
          ? (weightedGpaSum / totalWeight).toFixed(2)
          : (allSubjects.reduce((acc, sub) => acc + sub.gradePoint, 0) / allSubjects.length).toFixed(2);
      } else {
        gpa = (allSubjects.reduce((acc, sub) => acc + sub.gradePoint, 0) / allSubjects.length).toFixed(2);
      }
    }

    return {
      student: s.student,
      total,
      gpa,
      hasFail,
      result: hasFail ? 'FAIL' : 'PASS',
    };
  });

  assignTieAwareRanks(rows);

  return { rows, method, finalExamName };
}

module.exports = {
  assignTieAwareRanks,
  computeExamWiseResults,
  computeAnnualResults,
};
