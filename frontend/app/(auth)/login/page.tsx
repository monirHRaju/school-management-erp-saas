'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Mail, Lock, ArrowRight, Phone, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/context/AuthContext';
import { ApiError, apiRequest, type SchoolChoice } from '@/lib/api';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';

type LoginTab = 'staff' | 'guardian';

const DEMO_ACCOUNTS = {
  staff: [
    { label: 'Admin', email: 'admin@school.com', password: 'admin123' },
    { label: 'Staff', email: 'staff@school.com', password: 'staff123' },
    { label: 'Accountant', email: 'accounts@school.com', password: 'accounts123' },
    { label: 'Teacher', email: 'teacher@school.com', password: 'teacher123' },
  ],
  guardian: [
    { label: 'Guardian', phone: '01711111120', password: '01711111120' },
  ],
};

export default function LoginPage() {
  const { login } = useAuth();
  const t = useTranslations('login');
  const [tab, setTab] = useState<LoginTab>('staff');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [schoolChoices, setSchoolChoices] = useState<SchoolChoice[]>([]);
  const [selectedSchoolId, setSelectedSchoolId] = useState('');

  // Forgot password modal state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [fpStep, setFpStep] = useState<'request' | 'reset'>('request');
  const [fpPhone, setFpPhone] = useState('');
  const [fpSchools, setFpSchools] = useState<SchoolChoice[]>([]);
  const [fpSchoolId, setFpSchoolId] = useState('');
  const [fpOtp, setFpOtp] = useState('');
  const [fpNewPassword, setFpNewPassword] = useState('');
  const [fpBusy, setFpBusy] = useState(false);
  const [fpMsg, setFpMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (tab === 'staff') {
        await login({ email: email.trim(), password });
      } else {
        await login({
          phone: phone.trim(),
          password,
          ...(selectedSchoolId ? { schoolId: selectedSchoolId } : {}),
        });
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'MULTIPLE_SCHOOLS' && err.schools?.length) {
        setSchoolChoices(err.schools);
        setSelectedSchoolId(err.schools[0].schoolId);
      }
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  }

  function openForgotModal() {
    setFpPhone(phone);
    setFpStep('request');
    setFpSchools([]);
    setFpSchoolId('');
    setFpOtp('');
    setFpNewPassword('');
    setFpMsg(null);
    setForgotOpen(true);
  }

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setFpMsg(null);
    setFpBusy(true);
    try {
      const res = await apiRequest<{ success: boolean; message?: string }>(
        '/api/auth/forgot-password/request',
        {
          method: 'POST',
          body: JSON.stringify({
            phone: fpPhone.trim(),
            ...(fpSchoolId ? { schoolId: fpSchoolId } : {}),
          }),
        }
      );
      if (res.success) {
        setFpStep('reset');
        setFpMsg({ type: 'success', text: res.message || 'OTP sent to your phone.' });
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'MULTIPLE_SCHOOLS' && err.schools?.length) {
        setFpSchools(err.schools);
        setFpSchoolId(err.schools[0].schoolId);
      }
      setFpMsg({ type: 'error', text: err instanceof Error ? err.message : 'Failed to send OTP' });
    } finally {
      setFpBusy(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setFpMsg(null);
    setFpBusy(true);
    try {
      const res = await apiRequest<{ success: boolean; message?: string }>(
        '/api/auth/forgot-password/reset',
        {
          method: 'POST',
          body: JSON.stringify({
            phone: fpPhone.trim(),
            otp: fpOtp.trim(),
            newPassword: fpNewPassword,
            ...(fpSchoolId ? { schoolId: fpSchoolId } : {}),
          }),
        }
      );
      if (res.success) {
        setTab('guardian');
        setPhone(fpPhone.trim());
        setPassword('');
        setFpMsg({ type: 'success', text: res.message || 'Password reset successfully.' });
        setTimeout(() => setForgotOpen(false), 1100);
      }
    } catch (err) {
      setFpMsg({ type: 'error', text: err instanceof Error ? err.message : 'Failed to reset password' });
    } finally {
      setFpBusy(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* Language switcher */}
      <div className="flex justify-end mb-4">
        <LocaleSwitcher />
      </div>

      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold text-white">{t('welcome')}</h1>
        <p className="mt-2 text-zinc-500">{t('subtitle')}</p>
      </div>

      {/* Tabs */}
      <div className="flex rounded-xl bg-zinc-900 p-1 mb-6">
        <button
          type="button"
          onClick={() => { setTab('staff'); setError(''); }}
          className={`flex-1 py-2.5 text-sm font-medium rounded-lg transition-all ${
            tab === 'staff'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          {t('adminStaff')}
        </button>
        <button
          type="button"
          onClick={() => { setTab('guardian'); setError(''); }}
          className={`flex-1 py-2.5 text-sm font-medium rounded-lg transition-all ${
            tab === 'guardian'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          {t('guardian')}
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Email or Phone */}
        {tab === 'staff' ? (
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-zinc-400 mb-1.5">
              {t('emailLabel')}
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500 pointer-events-none" />
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('emailPlaceholder')}
                className="w-full bg-zinc-900 border border-zinc-700/60 text-zinc-100 placeholder-zinc-600 rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/40 transition-all"
              />
            </div>
          </div>
        ) : (
          <div>
            <label htmlFor="phone" className="block text-sm font-medium text-zinc-400 mb-1.5">
              {t('phoneLabel')}
            </label>
            <div className="relative">
              <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500 pointer-events-none" />
              <input
                id="phone"
                type="tel"
                required
                autoComplete="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setSchoolChoices([]);
                  setSelectedSchoolId('');
                }}
                placeholder={t('phonePlaceholder')}
                className="w-full bg-zinc-900 border border-zinc-700/60 text-zinc-100 placeholder-zinc-600 rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/40 transition-all"
              />
            </div>
          </div>
        )}

        {/* Password */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="password" className="block text-sm font-medium text-zinc-400">
              {t('passwordLabel')}
            </label>
            <button
              type="button"
              onClick={openForgotModal}
              className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors"
            >
              {t('forgotPassword')}
            </button>
          </div>
          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500 pointer-events-none" />
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full bg-zinc-900 border border-zinc-700/60 text-zinc-100 placeholder-zinc-600 rounded-xl pl-10 pr-12 py-3 text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/40 transition-all"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition-colors"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Multi-school selector when phone matches multiple schools */}
        {tab === 'guardian' && schoolChoices.length > 1 && (
          <div>
            <label htmlFor="schoolChoice" className="block text-sm font-medium text-zinc-400 mb-1.5">
              Select School
            </label>
            <select
              id="schoolChoice"
              value={selectedSchoolId}
              onChange={(e) => setSelectedSchoolId(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-700/60 text-zinc-100 rounded-xl px-3.5 py-3 text-sm focus:outline-none focus:border-indigo-500"
            >
              {schoolChoices.map((sc) => (
                <option key={sc.schoolId} value={sc.schoolId}>
                  {sc.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Error */}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3"
          >
            <span className="w-1.5 h-1.5 bg-red-400 rounded-full shrink-0" />
            <p className="text-sm text-red-400">{error}</p>
          </motion.div>
        )}

        {/* Submit */}
        <button
          type="submit"
          disabled={submitting}
          className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-60 text-white font-semibold py-3 rounded-xl transition-all shadow-lg shadow-indigo-600/25 hover:shadow-indigo-500/30 hover:-translate-y-0.5 disabled:hover:translate-y-0"
        >
          {submitting ? (
            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <>
              {t('signIn')}
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </form>

      {/* Demo accounts */}
      <div className="mt-5">
        <p className="text-xs text-zinc-600 text-center mb-2">{t('quickDemo')}</p>
        <div className="flex flex-wrap gap-2 justify-center">
          {(tab === 'staff' ? DEMO_ACCOUNTS.staff : DEMO_ACCOUNTS.guardian).map((demo) => (
            <button
              key={demo.label}
              type="button"
              onClick={() => {
                if ('email' in demo) {
                  setTab('staff');
                  setEmail(demo.email);
                } else {
                  setTab('guardian');
                  setPhone(demo.phone);
                }
                setPassword(demo.password);
                setError('');
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-700/50 bg-zinc-800/50 text-zinc-400 hover:text-zinc-200 hover:border-zinc-600 hover:bg-zinc-800 transition-all"
            >
              {demo.label}
            </button>
          ))}
        </div>
      </div>

      {/* Footer links */}
      <div className="mt-6 space-y-3">
        <p className="text-center text-sm text-zinc-600">
          {t('noAccount')}{' '}
          <Link href="/register" className="text-indigo-400 hover:text-indigo-300 font-medium transition-colors">
            {t('createFree')}
          </Link>
        </p>
        <p className="text-center text-xs text-zinc-700">
          {t('superAdmin')}{' '}
          <Link href="/super-admin/login" className="text-zinc-500 hover:text-zinc-400 transition-colors">
            {t('loginHere')}
          </Link>
        </p>
      </div>

      {/* Forgot Password via SMS OTP Modal */}
      {forgotOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Reset Password via Phone OTP</h3>
              <button type="button" onClick={() => setForgotOpen(false)} className="text-zinc-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            {fpStep === 'request' ? (
              <form onSubmit={handleRequestOtp} className="space-y-3">
                <p className="text-xs text-zinc-400">
                  Enter your registered phone number to receive a 6-digit verification OTP via SMS.
                </p>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Phone Number</label>
                  <input
                    type="tel"
                    required
                    placeholder="01XXXXXXXXX"
                    value={fpPhone}
                    onChange={(e) => {
                      setFpPhone(e.target.value);
                      setFpSchools([]);
                      setFpSchoolId('');
                    }}
                    className="w-full bg-zinc-900 border border-zinc-700/60 text-zinc-100 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-indigo-500"
                  />
                </div>
                {fpSchools.length > 1 && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1">Select School</label>
                    <select
                      value={fpSchoolId}
                      onChange={(e) => setFpSchoolId(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700/60 text-zinc-100 rounded-xl px-3.5 py-2.5 text-sm"
                    >
                      {fpSchools.map((sc) => (
                        <option key={sc.schoolId} value={sc.schoolId}>
                          {sc.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {fpMsg && (
                  <p className={`text-xs ${fpMsg.type === 'success' ? 'text-emerald-400' : 'text-red-400'}`}>
                    {fpMsg.text}
                  </p>
                )}
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setForgotOpen(false)}
                    className="rounded-xl border border-zinc-700 px-3.5 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-900"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={fpBusy}
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    {fpBusy ? 'Sending...' : 'Send OTP'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">6-Digit OTP</label>
                  <input
                    type="text"
                    required
                    placeholder="123456"
                    value={fpOtp}
                    onChange={(e) => setFpOtp(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-700/60 text-zinc-100 rounded-xl px-3.5 py-2.5 text-sm font-mono tracking-widest focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">New Password (min 6 chars)</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={fpNewPassword}
                    onChange={(e) => setFpNewPassword(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-700/60 text-zinc-100 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-indigo-500"
                  />
                </div>
                {fpMsg && (
                  <p className={`text-xs ${fpMsg.type === 'success' ? 'text-emerald-400' : 'text-red-400'}`}>
                    {fpMsg.text}
                  </p>
                )}
                <div className="flex justify-between items-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setFpStep('request');
                      setFpMsg(null);
                    }}
                    className="text-xs text-zinc-400 hover:text-zinc-200"
                  >
                    ← Resend OTP
                  </button>
                  <button
                    type="submit"
                    disabled={fpBusy}
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    {fpBusy ? 'Resetting...' : 'Reset Password'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </motion.div>
  );
}
