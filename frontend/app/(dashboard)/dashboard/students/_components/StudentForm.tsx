'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  Loader2,
  ArrowLeft,
  ArrowRight,
  ImageIcon,
  BookOpen,
  Eye,
  Check,
  X,
  User as UserIcon,
  Pencil,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { useAcademicConfig } from '@/lib/useAcademicConfig';
import type { Student, StudentFormData } from '@/types/student';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const STATUS_OPTIONS: { value: Student['status']; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'left', label: 'Left' },
  { value: 'graduated', label: 'Graduated' },
];

const GENDER_OPTIONS = ['Male', 'Female', 'Other'];
const BLOOD_GROUP_OPTIONS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const RELIGION_OPTIONS = ['Islam', 'Hinduism', 'Christian', 'Other'];

const MAX_PHOTO_SIZE = 200 * 1024; // 200 KB
const PHONE_REGEX = /^\d{11}$/;

const todayISO = () => new Date().toISOString().slice(0, 10);

const emptyForm: StudentFormData = {
  studentId: '',
  name: '',
  nameBn: '',
  bloodGroup: '',
  fatherName: '',
  fatherProfession: '',
  fatherMobile: '',
  fatherMonthlyIncome: '',
  motherName: '',
  motherProfession: '',
  motherMobile: '',
  motherMonthlyIncome: '',
  guardianName: '',
  guardianPhone: '',
  guardianRelation: '',
  whatsappNumber: '',
  address: '',
  photoUrl: '',
  shift: '',
  group: '',
  dateOfBirth: '',
  birthRegNo: '',
  gender: '',
  religion: '',
  class: '',
  section: '',
  session: '',
  rollNo: '',
  monthlyFee: '',
  admissionDate: todayISO(),
  status: 'active',
};

const selectClass = cn(
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'
);

interface StudentFormProps {
  student?: Student;
}

function ReviewItem({ label, value }: { label: string; value?: string | number | null }) {
  const display = value !== undefined && value !== null && String(value).trim() !== '' ? String(value) : '—';
  return (
    <div className="space-y-0.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-medium break-words">{display}</p>
    </div>
  );
}

export default function StudentForm({ student }: StudentFormProps) {
  const router = useRouter();
  const { token, user } = useAuth();
  const { classes, sections, shifts, groups, loading: configLoading } = useAcademicConfig();
  const isAdmin = user?.role === 'admin';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [form, setForm] = useState<StudentFormData>(() => {
    if (!student) return emptyForm;
    return {
      studentId: student.studentId ?? '',
      name: student.name,
      nameBn: student.nameBn ?? '',
      bloodGroup: student.bloodGroup ?? '',
      fatherName: student.fatherName ?? '',
      fatherProfession: student.fatherProfession ?? '',
      fatherMobile: student.fatherMobile ?? '',
      fatherMonthlyIncome: student.fatherMonthlyIncome != null ? String(student.fatherMonthlyIncome) : '',
      motherName: student.motherName ?? '',
      motherProfession: student.motherProfession ?? '',
      motherMobile: student.motherMobile ?? '',
      motherMonthlyIncome: student.motherMonthlyIncome != null ? String(student.motherMonthlyIncome) : '',
      guardianName: student.guardianName ?? '',
      guardianPhone: student.guardianPhone ?? '',
      guardianRelation: student.guardianRelation ?? '',
      whatsappNumber: student.whatsappNumber ?? '',
      address: student.address ?? '',
      photoUrl: student.photoUrl ?? '',
      shift: student.shift ?? '',
      group: student.group ?? '',
      dateOfBirth: student.dateOfBirth ? student.dateOfBirth.slice(0, 10) : '',
      birthRegNo: student.birthRegNo ?? '',
      gender: student.gender ?? '',
      religion: student.religion ?? '',
      class: student.class ?? '',
      section: student.section ?? '',
      session: student.session ?? '',
      rollNo: student.rollNo ?? '',
      monthlyFee: student.monthlyFee != null ? String(student.monthlyFee) : '',
      admissionDate: student.admissionDate ? student.admissionDate.slice(0, 10) : todayISO(),
      status: student.status,
    };
  });

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Manage object URL for selected photo file
  useEffect(() => {
    if (!photoFile) {
      setPhotoPreview(null);
      return;
    }
    const objectUrl = URL.createObjectURL(photoFile);
    setPhotoPreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [photoFile]);

  const activePhotoUrl = photoPreview || form.photoUrl?.trim() || null;

  // Session and class fee config state
  const [sessions, setSessions] = useState<{ _id: string; name: string; year: string }[]>([]);
  const [classFeeConfig, setClassFeeConfig] = useState<{ admissionFee: number; examFee: number; idCardFee: number; sessionFee: number; transcriptFee: number; tuitionFee: number } | null>(null);

  useEffect(() => {
    if (!token) return;
    apiRequest<{ success: boolean; data: { _id: string; name: string; year: string }[] }>(
      '/api/academic/sessions?status=active', { token }
    ).then((res) => setSessions(res.data)).catch(() => {});
  }, [token]);

  const handleClassChange = useCallback(async (className: string) => {
    set('class', className);
    if (!className || !token) { setClassFeeConfig(null); return; }
    try {
      const res = await apiRequest<{ success: boolean; data: { name: string; tuitionFee: number; admissionFee: number; examFee: number; idCardFee: number; sessionFee: number; transcriptFee: number }[] }>(
        `/api/academic/classes?status=active`, { token }
      );
      const cls = res.data.find((c) => c.name === className);
      if (cls) {
        setClassFeeConfig(cls);
        if (cls.tuitionFee > 0) {
          setForm((f) => ({ ...f, monthlyFee: f.monthlyFee || String(cls.tuitionFee) }));
        }
      } else {
        setClassFeeConfig(null);
      }
    } catch (_) {
      setClassFeeConfig(null);
    }
  }, [token]);

  const set = <K extends keyof StudentFormData>(key: K, value: StudentFormData[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setPhotoFile(null);
      return;
    }
    if (file.size > MAX_PHOTO_SIZE) {
      toast.error('Image size must not exceed 200KB.');
      e.target.value = '';
      setPhotoFile(null);
      return;
    }
    setPhotoFile(file);
  };

  const clearSelectedPhoto = () => {
    setPhotoFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const validateStep1 = () => {
    if (isAdmin && form.studentId?.trim() && !/^\d{6}$/.test(form.studentId.trim())) {
      toast.error('Student ID must be exactly 6 digits.');
      return false;
    }
    if (photoFile && photoFile.size > MAX_PHOTO_SIZE) {
      toast.error('Image size must not exceed 200KB.');
      return false;
    }
    if (!form.name.trim()) {
      toast.error('Student Name is required.');
      return false;
    }
    const guardianPhone = form.guardianPhone?.trim() || '';
    if (!guardianPhone) {
      toast.error('Phone Number is required.');
      return false;
    }
    if (!PHONE_REGEX.test(guardianPhone)) {
      toast.error('Phone Number must be exactly 11 digits.');
      return false;
    }
    if (form.whatsappNumber?.trim() && !PHONE_REGEX.test(form.whatsappNumber.trim())) {
      toast.error('WhatsApp Number must be exactly 11 digits.');
      return false;
    }
    if (!form.fatherName?.trim()) {
      toast.error('Father Name is required.');
      return false;
    }
    if (form.fatherMobile?.trim() && !PHONE_REGEX.test(form.fatherMobile.trim())) {
      toast.error('Father Mobile must be exactly 11 digits.');
      return false;
    }
    if (form.motherMobile?.trim() && !PHONE_REGEX.test(form.motherMobile.trim())) {
      toast.error('Mother Mobile must be exactly 11 digits.');
      return false;
    }
    if (!form.dateOfBirth?.trim()) {
      toast.error('Date of Birth is required.');
      return false;
    }
    if (!form.gender?.trim()) {
      toast.error('Gender is required.');
      return false;
    }
    return true;
  };

  const validateStep2 = () => {
    if (!form.class?.trim()) {
      toast.error('Class is required.');
      return false;
    }
    if (!form.session?.trim()) {
      toast.error('Academic Session is required.');
      return false;
    }
    if (!form.admissionDate?.trim()) {
      toast.error('Admission Date is required.');
      return false;
    }
    return true;
  };

  const nextStep = () => {
    if (step === 1 && !validateStep1()) return;
    if (step === 2 && !validateStep2()) return;
    setStep((s) => (s < 3 ? ((s + 1) as 1 | 2 | 3) : s));
  };
  const prevStep = () => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : s));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step !== 3) return;
    if (!token) return;
    if (!validateStep1()) {
      setStep(1);
      return;
    }
    if (!validateStep2()) {
      setStep(2);
      return;
    }
    setSaving(true);
    try {
      let photoUrl = form.photoUrl?.trim() || undefined;

      if (photoFile) {
        if (photoFile.size > MAX_PHOTO_SIZE) {
          throw new Error('Image size must not exceed 200KB.');
        }
        const toBase64 = (file: File) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(file);
          });

        const dataUrl = await toBase64(photoFile);
        const uploadRes = await apiRequest<{
          success: boolean;
          data?: { url: string };
          error?: string;
        }>('/api/students/photo', {
          method: 'POST',
          body: JSON.stringify({ image: dataUrl }),
          token,
        });
        if (!uploadRes.success || !uploadRes.data) {
          throw new Error(uploadRes.error || 'Photo upload failed');
        }
        photoUrl = uploadRes.data.url;
      }

      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        nameBn: form.nameBn?.trim() || undefined,
        bloodGroup: form.bloodGroup?.trim() || undefined,
        fatherName: form.fatherName?.trim() || undefined,
        fatherProfession: form.fatherProfession?.trim() || undefined,
        fatherMobile: form.fatherMobile?.trim() || undefined,
        fatherMonthlyIncome: form.fatherMonthlyIncome?.trim() || undefined,
        motherName: form.motherName?.trim() || undefined,
        motherProfession: form.motherProfession?.trim() || undefined,
        motherMobile: form.motherMobile?.trim() || undefined,
        motherMonthlyIncome: form.motherMonthlyIncome?.trim() || undefined,
        guardianName: form.guardianName?.trim() || undefined,
        guardianPhone: form.guardianPhone?.trim() || undefined,
        guardianRelation: form.guardianRelation?.trim() || undefined,
        whatsappNumber: form.whatsappNumber?.trim() || undefined,
        address: form.address?.trim() || undefined,
        photoUrl,
        shift: form.shift?.trim() || undefined,
        group: form.group?.trim() || undefined,
        dateOfBirth: form.dateOfBirth?.trim() || undefined,
        birthRegNo: form.birthRegNo?.trim() || undefined,
        gender: form.gender?.trim() || undefined,
        religion: form.religion?.trim() || undefined,
        class: form.class?.trim() || undefined,
        section: form.section?.trim() || undefined,
        session: form.session?.trim() || undefined,
        rollNo: form.rollNo?.trim() || undefined,
        monthlyFee: form.monthlyFee?.trim() || undefined,
        admissionDate: form.admissionDate?.trim() || undefined,
        status: form.status,
      };

      // Only send studentId if admin and value differs / exists
      if (isAdmin && form.studentId?.trim()) {
        payload.studentId = form.studentId.trim();
      }

      if (student) {
        await apiRequest(`/api/students/${student._id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
          token,
        });
        toast.success('Student updated successfully.');
      } else {
        await apiRequest('/api/students', {
          method: 'POST',
          body: JSON.stringify(payload),
          token,
        });
        toast.success('Student added successfully.');
      }
      router.push('/dashboard/students');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const STEPS = [
    { num: 1 as const, label: "Student's Information", icon: ImageIcon },
    { num: 2 as const, label: 'Admission Details', icon: BookOpen },
    { num: 3 as const, label: 'Review & Preview', icon: Eye },
  ];

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.push('/dashboard/students')}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h1 className="text-2xl font-bold tracking-tight text-center flex-1">
          {student ? 'Edit Student' : 'New admission form'}
        </h1>
        <div className="w-10" />
      </div>

      {/* Stepper */}
      <div className="flex justify-center">
        <div className="inline-flex items-center gap-1 rounded-full border border-border bg-card p-1 shadow-sm">
          {STEPS.map(({ num, label, icon: Icon }) => {
            const active = step === num;
            const done = step > num;
            return (
              <button
                key={num}
                type="button"
                onClick={() => {
                  if (num < step) {
                    setStep(num);
                  } else if (num === 2 && validateStep1()) {
                    setStep(2);
                  } else if (num === 3 && validateStep1() && validateStep2()) {
                    setStep(3);
                  }
                }}
                className={cn(
                  'flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-linear-to-r from-violet-600 to-violet-500 text-white shadow-sm'
                    : done
                    ? 'text-violet-600 dark:text-violet-400 hover:bg-violet-50 dark:hover:bg-violet-950/30'
                    : 'text-muted-foreground hover:bg-muted/50'
                )}
              >
                {done ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'TEXTAREA' && step < 3) {
            e.preventDefault();
            nextStep();
          }
        }}
      >
        <Card>
          <CardContent className="p-5 sm:p-8 space-y-5">
            {/* ─── STEP 1: Student's Information ─────────────────────── */}
            {step === 1 && (
              <>
                <div className="grid gap-4 sm:grid-cols-2 items-start">
                  <div className="space-y-2">
                    <Label htmlFor="studentId">Student ID {!student && <span className="text-xs text-muted-foreground">(auto)</span>}</Label>
                    <Input
                      id="studentId"
                      inputMode="numeric"
                      pattern="\d{6}"
                      maxLength={6}
                      value={form.studentId ?? ''}
                      onChange={(e) => set('studentId', e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder={student ? '' : 'Will be generated automatically'}
                      disabled={!isAdmin && !!student}
                      readOnly={!isAdmin}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="photo">
                      Photo <span className="text-xs text-muted-foreground">(Max 200KB)</span>
                    </Label>
                    <Input
                      ref={fileInputRef}
                      id="photo"
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoChange}
                    />
                    {activePhotoUrl && (
                      <div className="flex items-center gap-3 pt-1">
                        <img
                          src={activePhotoUrl}
                          alt="Student photo preview"
                          className="h-16 w-16 rounded-lg object-cover border border-border shadow-xs"
                        />
                        <div className="flex-1 min-w-0 text-xs text-muted-foreground space-y-1">
                          {photoFile ? (
                            <>
                              <p className="font-medium text-foreground truncate">{photoFile.name}</p>
                              <p>{(photoFile.size / 1024).toFixed(1)} KB</p>
                              <button
                                type="button"
                                onClick={clearSelectedPhoto}
                                className="inline-flex items-center gap-1 text-destructive hover:underline font-medium"
                              >
                                <X className="h-3 w-3" /> Remove photo
                              </button>
                            </>
                          ) : (
                            <p>Current uploaded photo</p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="name">Student Name <span className="text-destructive">*</span></Label>
                    <Input id="name" value={form.name} onChange={(e) => set('name', e.target.value)} required placeholder="Student Name" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="nameBn">Name (বাংলা)</Label>
                    <Input id="nameBn" value={form.nameBn ?? ''} onChange={(e) => set('nameBn', e.target.value)} placeholder="শিক্ষার্থীর নাম" />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="guardianPhone">Phone Number <span className="text-destructive">*</span></Label>
                    <Input
                      id="guardianPhone"
                      inputMode="numeric"
                      maxLength={11}
                      value={form.guardianPhone ?? ''}
                      onChange={(e) => set('guardianPhone', e.target.value.replace(/\D/g, '').slice(0, 11))}
                      required
                      placeholder="01XXXXXXXXX"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="whatsappNumber">WhatsApp Number</Label>
                    <Input
                      id="whatsappNumber"
                      inputMode="numeric"
                      maxLength={11}
                      value={form.whatsappNumber ?? ''}
                      onChange={(e) => set('whatsappNumber', e.target.value.replace(/\D/g, '').slice(0, 11))}
                      placeholder="01XXXXXXXXX"
                    />
                  </div>
                </div>

                {/* Father's Details */}
                <div className="rounded-lg border border-border/70 bg-muted/20 p-4 space-y-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Father&apos;s Information</p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="fatherName">Father Name <span className="text-destructive">*</span></Label>
                      <Input id="fatherName" value={form.fatherName ?? ''} onChange={(e) => set('fatherName', e.target.value)} required placeholder="Father Name" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="fatherMobile">Father Mobile</Label>
                      <Input
                        id="fatherMobile"
                        inputMode="numeric"
                        maxLength={11}
                        value={form.fatherMobile ?? ''}
                        onChange={(e) => set('fatherMobile', e.target.value.replace(/\D/g, '').slice(0, 11))}
                        placeholder="01XXXXXXXXX"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="fatherProfession">Father Profession</Label>
                      <Input id="fatherProfession" value={form.fatherProfession ?? ''} onChange={(e) => set('fatherProfession', e.target.value)} placeholder="e.g. Farmer, Teacher" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="fatherMonthlyIncome">Father Monthly Income (৳)</Label>
                      <Input id="fatherMonthlyIncome" type="number" min="0" value={form.fatherMonthlyIncome ?? ''} onChange={(e) => set('fatherMonthlyIncome', e.target.value)} placeholder="e.g. 25000" />
                    </div>
                  </div>
                </div>

                {/* Mother's Details */}
                <div className="rounded-lg border border-border/70 bg-muted/20 p-4 space-y-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Mother&apos;s Information</p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="motherName">Mother Name</Label>
                      <Input id="motherName" value={form.motherName ?? ''} onChange={(e) => set('motherName', e.target.value)} placeholder="Mother Name" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="motherMobile">Mother Mobile</Label>
                      <Input
                        id="motherMobile"
                        inputMode="numeric"
                        maxLength={11}
                        value={form.motherMobile ?? ''}
                        onChange={(e) => set('motherMobile', e.target.value.replace(/\D/g, '').slice(0, 11))}
                        placeholder="01XXXXXXXXX"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="motherProfession">Mother Profession</Label>
                      <Input id="motherProfession" value={form.motherProfession ?? ''} onChange={(e) => set('motherProfession', e.target.value)} placeholder="e.g. Homemaker, Doctor" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="motherMonthlyIncome">Mother Monthly Income (৳)</Label>
                      <Input id="motherMonthlyIncome" type="number" min="0" value={form.motherMonthlyIncome ?? ''} onChange={(e) => set('motherMonthlyIncome', e.target.value)} placeholder="e.g. 0" />
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="guardianName">Guardian Name</Label>
                    <Input id="guardianName" value={form.guardianName ?? ''} onChange={(e) => set('guardianName', e.target.value)} placeholder="Guardian / emergency contact" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="guardianRelation">Guardian Relation</Label>
                    <Input id="guardianRelation" value={form.guardianRelation ?? ''} onChange={(e) => set('guardianRelation', e.target.value)} placeholder="e.g. Father, Uncle" />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="dateOfBirth">Date of Birth <span className="text-destructive">*</span></Label>
                    <Input id="dateOfBirth" type="date" value={form.dateOfBirth ?? ''} onChange={(e) => set('dateOfBirth', e.target.value)} required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="birthRegNo">Birth Registration No</Label>
                    <Input id="birthRegNo" value={form.birthRegNo ?? ''} onChange={(e) => set('birthRegNo', e.target.value)} placeholder="Birth registration number" />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor="gender">Gender <span className="text-destructive">*</span></Label>
                    <select id="gender" value={form.gender ?? ''} onChange={(e) => set('gender', e.target.value)} required className={selectClass}>
                      <option value="">Select Gender</option>
                      {GENDER_OPTIONS.map((g) => <option key={g} value={g}>{g}</option>)}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="religion">Religion</Label>
                    <select id="religion" value={form.religion ?? ''} onChange={(e) => set('religion', e.target.value)} className={selectClass}>
                      <option value="">Select religion</option>
                      {RELIGION_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="bloodGroup">Blood Group</Label>
                    <select id="bloodGroup" value={form.bloodGroup ?? ''} onChange={(e) => set('bloodGroup', e.target.value)} className={selectClass}>
                      <option value="">Select</option>
                      {BLOOD_GROUP_OPTIONS.map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="address">Full Address</Label>
                  <textarea
                    id="address"
                    value={form.address ?? ''}
                    onChange={(e) => set('address', e.target.value)}
                    placeholder="Enter full address"
                    rows={3}
                    className={cn(
                      'flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 resize-none'
                    )}
                  />
                </div>
              </>
            )}

            {/* ─── STEP 2: Admission Details ─────────────────────────── */}
            {step === 2 && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="class">Class <span className="text-destructive">*</span></Label>
                    <select id="class" value={form.class ?? ''} onChange={(e) => handleClassChange(e.target.value)} required className={selectClass} disabled={configLoading}>
                      <option value="">Select class</option>
                      {classes.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="section">Section</Label>
                    <select id="section" value={form.section ?? ''} onChange={(e) => set('section', e.target.value)} className={selectClass} disabled={configLoading}>
                      <option value="">Select section</option>
                      {sections.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                </div>

                {classFeeConfig && form.class && (
                  <div className="rounded-lg border border-blue-200 dark:border-blue-900/40 bg-blue-50/50 dark:bg-blue-950/20 p-4 text-sm space-y-2">
                    <p className="font-semibold text-blue-700 dark:text-blue-300">Class Fee Configuration — {form.class}</p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 text-xs">
                      {classFeeConfig.admissionFee > 0 && <p><span className="text-muted-foreground">Admission:</span> ৳{classFeeConfig.admissionFee.toLocaleString()}</p>}
                      {classFeeConfig.examFee > 0 && <p><span className="text-muted-foreground">Exam:</span> ৳{classFeeConfig.examFee.toLocaleString()}</p>}
                      {classFeeConfig.idCardFee > 0 && <p><span className="text-muted-foreground">ID Card:</span> ৳{classFeeConfig.idCardFee.toLocaleString()}</p>}
                      {classFeeConfig.sessionFee > 0 && <p><span className="text-muted-foreground">Session:</span> ৳{classFeeConfig.sessionFee.toLocaleString()}</p>}
                      {classFeeConfig.transcriptFee > 0 && <p><span className="text-muted-foreground">Transcript:</span> ৳{classFeeConfig.transcriptFee.toLocaleString()}</p>}
                      {classFeeConfig.tuitionFee > 0 && <p><span className="text-muted-foreground">Tuition:</span> ৳{classFeeConfig.tuitionFee.toLocaleString()}</p>}
                    </div>
                    <p className="text-xs text-muted-foreground">One-time fees will be auto-created as fee records upon admission.</p>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="session">Academic Session <span className="text-destructive">*</span></Label>
                    <select id="session" value={form.session ?? ''} onChange={(e) => set('session', e.target.value)} required className={selectClass}>
                      <option value="">Select session</option>
                      {sessions.map((s) => <option key={s._id} value={s.name}>{s.name}{s.year ? ` (${s.year})` : ''}</option>)}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="monthlyFee">Monthly Fee (৳)</Label>
                    <Input id="monthlyFee" type="number" min="0" value={form.monthlyFee ?? ''} onChange={(e) => set('monthlyFee', e.target.value)} placeholder="e.g. 1500" />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="shift">Shift</Label>
                    <select id="shift" value={form.shift ?? ''} onChange={(e) => set('shift', e.target.value)} className={selectClass} disabled={configLoading}>
                      <option value="">Select shift</option>
                      {shifts.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="group">Group</Label>
                    <select id="group" value={form.group ?? ''} onChange={(e) => set('group', e.target.value)} className={selectClass} disabled={configLoading}>
                      <option value="">Select group</option>
                      {groups.map((g) => <option key={g} value={g}>{g}</option>)}
                    </select>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor="rollNo">Roll No</Label>
                    <Input id="rollNo" value={form.rollNo ?? ''} onChange={(e) => set('rollNo', e.target.value)} placeholder="Roll number" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="admissionDate">Admission Date <span className="text-destructive">*</span></Label>
                    <Input id="admissionDate" type="date" value={form.admissionDate ?? ''} onChange={(e) => set('admissionDate', e.target.value)} required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="status">Status</Label>
                    <select id="status" value={form.status} onChange={(e) => set('status', e.target.value as Student['status'])} className={selectClass}>
                      {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                </div>
              </>
            )}

            {/* ─── STEP 3: Review & Preview ──────────────────────────── */}
            {step === 3 && (
              <div className="space-y-5">
                {/* Student Profile Banner */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-xl border border-violet-200 dark:border-violet-900/40 bg-violet-50/50 dark:bg-violet-950/20 p-4">
                  {activePhotoUrl ? (
                    <img
                      src={activePhotoUrl}
                      alt={form.name || 'Student photo'}
                      className="h-20 w-20 rounded-xl object-cover border border-violet-300 dark:border-violet-800 shadow-xs shrink-0"
                    />
                  ) : (
                    <div className="h-20 w-20 rounded-xl border border-dashed border-violet-300 dark:border-violet-800 bg-background/60 flex items-center justify-center text-muted-foreground shrink-0">
                      <UserIcon className="h-8 w-8" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-foreground">{form.name || '—'}</h2>
                      {form.nameBn && (
                        <span className="text-sm text-muted-foreground">({form.nameBn})</span>
                      )}
                      <span className="inline-flex items-center rounded-full bg-violet-600/10 px-2.5 py-0.5 text-xs font-medium text-violet-700 dark:text-violet-300 capitalize">
                        {form.status}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Student ID: <span className="font-medium text-foreground">{form.studentId?.trim() || 'Auto-generated upon submission'}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Class: <span className="font-medium text-foreground">{form.class || '—'}</span>
                      {form.section ? ` · Section ${form.section}` : ''}
                      {form.rollNo ? ` · Roll ${form.rollNo}` : ''}
                      {form.session ? ` · Session ${form.session}` : ''}
                    </p>
                  </div>
                </div>

                {/* Personal & Contact Information */}
                <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-border pb-2">
                    <h3 className="text-sm font-semibold text-foreground">Personal &amp; Contact Information</h3>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setStep(1)}
                      className="h-7 px-2 text-xs gap-1 text-violet-600 dark:text-violet-400"
                    >
                      <Pencil className="h-3 w-3" /> Edit
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                    <ReviewItem label="Phone Number" value={form.guardianPhone} />
                    <ReviewItem label="WhatsApp Number" value={form.whatsappNumber} />
                    <ReviewItem label="Date of Birth" value={form.dateOfBirth} />
                    <ReviewItem label="Birth Registration No" value={form.birthRegNo} />
                    <ReviewItem label="Gender" value={form.gender} />
                    <ReviewItem label="Religion" value={form.religion} />
                    <ReviewItem label="Blood Group" value={form.bloodGroup} />
                    <div className="col-span-2">
                      <ReviewItem label="Full Address" value={form.address} />
                    </div>
                  </div>
                </div>

                {/* Parents & Guardian Information */}
                <div className="rounded-xl border border-border bg-card p-4 space-y-4">
                  <div className="flex items-center justify-between border-b border-border pb-2">
                    <h3 className="text-sm font-semibold text-foreground">Parents &amp; Guardian Details</h3>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setStep(1)}
                      className="h-7 px-2 text-xs gap-1 text-violet-600 dark:text-violet-400"
                    >
                      <Pencil className="h-3 w-3" /> Edit
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <ReviewItem label="Father Name" value={form.fatherName} />
                    <ReviewItem label="Father Mobile" value={form.fatherMobile} />
                    <ReviewItem label="Father Profession" value={form.fatherProfession} />
                    <ReviewItem
                      label="Father Monthly Income"
                      value={form.fatherMonthlyIncome ? `৳ ${Number(form.fatherMonthlyIncome).toLocaleString()}` : undefined}
                    />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-border/60">
                    <ReviewItem label="Mother Name" value={form.motherName} />
                    <ReviewItem label="Mother Mobile" value={form.motherMobile} />
                    <ReviewItem label="Mother Profession" value={form.motherProfession} />
                    <ReviewItem
                      label="Mother Monthly Income"
                      value={form.motherMonthlyIncome ? `৳ ${Number(form.motherMonthlyIncome).toLocaleString()}` : undefined}
                    />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-2 border-t border-border/60">
                    <ReviewItem label="Guardian Name" value={form.guardianName} />
                    <ReviewItem label="Guardian Relation" value={form.guardianRelation} />
                    <ReviewItem label="Guardian Phone" value={form.guardianPhone} />
                  </div>
                </div>

                {/* Admission & Fee Information */}
                <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-border pb-2">
                    <h3 className="text-sm font-semibold text-foreground">Admission &amp; Fee Details</h3>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setStep(2)}
                      className="h-7 px-2 text-xs gap-1 text-violet-600 dark:text-violet-400"
                    >
                      <Pencil className="h-3 w-3" /> Edit
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <ReviewItem label="Class" value={form.class} />
                    <ReviewItem label="Section" value={form.section} />
                    <ReviewItem label="Academic Session" value={form.session} />
                    <ReviewItem
                      label="Monthly Fee"
                      value={`৳ ${form.monthlyFee ? Number(form.monthlyFee).toLocaleString() : '0'}`}
                    />
                    <ReviewItem label="Shift" value={form.shift} />
                    <ReviewItem label="Group" value={form.group} />
                    <ReviewItem label="Roll No" value={form.rollNo} />
                    <ReviewItem label="Admission Date" value={form.admissionDate} />
                  </div>

                  {classFeeConfig && form.class && (
                    <div className="rounded-lg border border-blue-200 dark:border-blue-900/40 bg-blue-50/50 dark:bg-blue-950/20 p-3 text-xs space-y-1.5 mt-2">
                      <p className="font-semibold text-blue-700 dark:text-blue-300">
                        One-Time Class Fees ({form.class})
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1">
                        {classFeeConfig.admissionFee > 0 && <p><span className="text-muted-foreground">Admission:</span> ৳{classFeeConfig.admissionFee.toLocaleString()}</p>}
                        {classFeeConfig.examFee > 0 && <p><span className="text-muted-foreground">Exam:</span> ৳{classFeeConfig.examFee.toLocaleString()}</p>}
                        {classFeeConfig.idCardFee > 0 && <p><span className="text-muted-foreground">ID Card:</span> ৳{classFeeConfig.idCardFee.toLocaleString()}</p>}
                        {classFeeConfig.sessionFee > 0 && <p><span className="text-muted-foreground">Session:</span> ৳{classFeeConfig.sessionFee.toLocaleString()}</p>}
                        {classFeeConfig.transcriptFee > 0 && <p><span className="text-muted-foreground">Transcript:</span> ৳{classFeeConfig.transcriptFee.toLocaleString()}</p>}
                        {classFeeConfig.tuitionFee > 0 && <p><span className="text-muted-foreground">Default Tuition:</span> ৳{classFeeConfig.tuitionFee.toLocaleString()}</p>}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Navigation */}
            <div className="flex items-center justify-between pt-3 border-t border-border">
              {step > 1 ? (
                <Button type="button" variant="outline" onClick={prevStep} disabled={saving} className="gap-2">
                  <ArrowLeft className="h-4 w-4" /> Back
                </Button>
              ) : (
                <Button type="button" variant="ghost" onClick={() => router.push('/dashboard/students')} disabled={saving}>
                  Cancel
                </Button>
              )}

              {step < 3 ? (
                <Button
                  key="next-btn"
                  type="button"
                  onClick={nextStep}
                  className="gap-2 bg-linear-to-r from-violet-600 to-violet-500 hover:opacity-95 text-white"
                >
                  Next <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button
                  key="submit-btn"
                  type="submit"
                  disabled={saving}
                  className="gap-2 bg-linear-to-r from-violet-600 to-violet-500 hover:opacity-95 text-white"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {student ? 'Save Changes' : 'Submit Admission'}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
