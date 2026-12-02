'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
} from 'lucide-react';
import { useLanguage } from '@/frontend/lib/i18n';
import { useTheme } from '@/frontend/lib/theme';

interface AuthFormProps {
  mode: 'login' | 'register';
}

function getOAuthErrorMessage(code: string | null, lang: 'km' | 'en'): string | null {
  if (!code) return null;
  if (code === 'google_not_configured') {
    return lang === 'km'
      ? 'Google Login ទាមទារការកំណត់ Supabase Auth ក្នុង Vercel Environment Variables (ឬ .env.local) ជាមុនសិន។ សូមប្រើអ៊ីមែល និងពាក្យសម្ងាត់!'
      : 'Google Login requires Supabase Auth in Vercel Environment Variables (or .env.local). Please sign in with email and password.';
  }
  if (code === 'google_oauth_failed' || code === 'oauth_callback_failed') {
    return lang === 'km'
      ? 'ការភ្ជាប់ Google មិនបានជោគជ័យទេ។ សូមព្យាយាមម្តងទៀត ឬចូលដោយប្រើអ៊ីមែល។'
      : 'Google sign-in could not be completed. Please try again or sign in with email.';
  }
  return lang === 'km'
    ? 'សូមចូលគណនីដើម្បីបន្តប្រើប្រាស់ Studio Post។'
    : 'Please sign in to continue to Studio Post.';
}

export function AuthForms({ mode }: AuthFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale: lang, setLocale } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const toggleLang = () => setLocale(lang === 'km' ? 'en' : 'km');

  const nextParam = searchParams.get('next') ?? '/';
  const safeNext = nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/';
  const queryError = getOAuthErrorMessage(searchParams.get('error'), lang);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(queryError);

  const isLogin = mode === 'login';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const endpoint = isLogin ? '/api/auth/login' : '/api/auth/register';
      const payload = isLogin
        ? { email: email.trim(), password }
        : { name: name.trim(), email: email.trim(), password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        details?: Record<string, string[] | undefined>;
      };

      if (!res.ok) {
        const firstFieldError = data.details
          ? Object.values(data.details).flat().find(Boolean)
          : undefined;
        setErrorMsg(
          firstFieldError ??
            data.error ??
            (lang === 'km'
              ? 'មានបញ្ហាក្នុងការផ្ទៀងផ្ទាត់គណនី។ សូមព្យាយាមម្តងទៀត។'
              : 'Authentication failed. Please check your details and try again.')
        );
        return;
      }

      router.push(safeNext);
      router.refresh();
    } catch {
      setErrorMsg(
        lang === 'km'
          ? 'មិនអាចភ្ជាប់ទៅម៉ាស៊ីនមេបានទេ។ សូមពិនិត្យអ៊ីនធឺណិតរបស់អ្នក។'
          : 'Network error. Please check your connection and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="relative flex min-h-screen flex-col justify-between overflow-x-hidden px-4 py-4 sm:px-6 sm:py-5"
      style={{ backgroundColor: 'var(--cp-canvas)', color: 'var(--cp-text)' }}
    >
      {/* Subtle Ambient Brand Glow */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute -top-28 left-1/2 h-80 w-[40rem] -translate-x-1/2 rounded-full opacity-25 blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(99,102,241,0.52) 0%, rgba(124,58,237,0.20) 50%, transparent 72%)',
          }}
        />
      </div>

      {/* Top Navigation Controls */}
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between">
        <Link href="/login" className="group flex items-center gap-2.5">
          <div className="cp-icon-purple flex h-9 w-9 items-center justify-center rounded-xl transition-transform group-hover:scale-105">
            <Sparkles className="h-4.5 w-4.5" />
          </div>
          <div className="leading-tight">
            <div className="text-[15px] font-bold tracking-wider" style={{ color: 'var(--cp-text)' }}>
              STUDIO POST
            </div>
            <div
              className="text-[9.5px] font-semibold uppercase tracking-[0.14em]"
              style={{ color: 'var(--cp-text-muted)' }}
            >
              CREATE. AUTOMATE. GROW.
            </div>
          </div>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLang}
            className="cp-header-control px-3"
            aria-label="Toggle language"
          >
            <Globe className="h-3.5 w-3.5 text-indigo-400" />
            <span>{lang === 'km' ? 'ភាសាខ្មែរ' : 'English'}</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="cp-header-control w-9 px-0"
            aria-label="Toggle dark or light theme"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-indigo-500" />
            )}
          </button>
        </div>
      </header>

      {/* Main Auth Card */}
      <main className="relative z-10 mx-auto my-auto w-full max-w-[432px] py-5 cp-animate-in">
        <div className="cp-card rounded-2xl p-6 sm:p-7">
          <div className="mb-5 text-center">
            <div className="cp-icon-purple mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="cp-heading text-[22px] font-bold leading-snug">
              {isLogin
                ? lang === 'km'
                  ? 'ចូលគណនី Studio Post'
                  : 'Sign in to Studio Post'
                : lang === 'km'
                  ? 'បង្កើតគណនីថ្មី'
                  : 'Create your account'}
            </h1>
            <p
              className="mx-auto mt-1.5 max-w-[340px] text-balance text-[13px] leading-relaxed"
              style={{ color: 'var(--cp-text-muted)' }}
            >
              {isLogin
                ? lang === 'km'
                  ? 'គ្រប់គ្រង Facebook Pages, កំណត់ពេលផុស និងឆ្លើយតបខំមិនដោយស្វ័យប្រវត្តិ'
                  : 'Manage Facebook Pages, schedule posts, and automate comment replies'
                : lang === 'km'
                  ? 'ចាប់ផ្តើមប្រើប្រាស់ Studio Post ដោយឥតគិតថ្លៃ ជាមួយសុវត្ថិភាពខ្ពស់'
                  : 'Start managing your Facebook Pages with secure OAuth 2.0 & automation'}
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="cp-badge-rose mb-4 flex items-start gap-2.5 rounded-xl p-3 text-xs font-medium leading-relaxed"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {!isLogin && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="mb-1.5 block text-xs font-semibold"
                  style={{ color: 'var(--cp-text-secondary)' }}
                >
                  {lang === 'km' ? 'ឈ្មោះពេញ (Full Name)' : 'Full Name'}
                </label>
                <div className="relative">
                  <User
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                    style={{ color: 'var(--cp-text-muted)' }}
                  />
                  <input
                    id="auth-name"
                    type="text"
                    required
                    minLength={2}
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={lang === 'km' ? 'ឧ. សុខា វណ្ណា' : 'e.g. Dara Chan'}
                    className="cp-input h-11 pl-11 pr-3.5"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-xs font-semibold"
                style={{ color: 'var(--cp-text-secondary)' }}
              >
                {lang === 'km' ? 'អ៊ីមែល (Email)' : 'Email Address'}
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                  style={{ color: 'var(--cp-text-muted)' }}
                />
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@business.com"
                  className="cp-input h-11 pl-11 pr-3.5"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-xs font-semibold"
                style={{ color: 'var(--cp-text-secondary)' }}
              >
                {lang === 'km' ? 'ពាក្យសម្ងាត់ (Password)' : 'Password'}
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                  style={{ color: 'var(--cp-text-muted)' }}
                />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={isLogin ? 1 : 8}
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    isLogin
                      ? '••••••••'
                      : lang === 'km'
                        ? 'យ៉ាងតិច ៨ តួអក្សរ'
                        : 'At least 8 characters'
                  }
                  className="cp-input h-11 pl-11 pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-[var(--cp-control-hover)]"
                  style={{ color: 'var(--cp-text-muted)' }}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="cp-btn-primary mt-1 h-11 w-full text-sm"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{lang === 'km' ? 'កំពុងដំណើរការ...' : 'Please wait...'}</span>
                </>
              ) : (
                <>
                  <span>
                    {isLogin
                      ? lang === 'km'
                        ? 'ចូលគណនី (Login)'
                        : 'Sign In'
                      : lang === 'km'
                        ? 'បង្កើតគណនីថ្មី (Sign Up)'
                        : 'Create Account'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* Divider + Optional Google OAuth */}
          <div className="my-4 flex items-center gap-3">
            <div className="h-px flex-1" style={{ backgroundColor: 'var(--cp-border)' }} />
            <span className="text-[11px] font-medium" style={{ color: 'var(--cp-text-muted)' }}>
              {lang === 'km' ? 'ឬ បន្តជាមួយ' : 'OR CONTINUE WITH'}
            </span>
            <div className="h-px flex-1" style={{ backgroundColor: 'var(--cp-border)' }} />
          </div>

          <a
            href={`/api/auth/google?next=${encodeURIComponent(safeNext)}`}
            className="cp-btn-secondary h-11 w-full text-sm"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
            <span>{lang === 'km' ? 'បន្តជាមួយ Google' : 'Continue with Google'}</span>
          </a>

          {/* Switch Login <-> Register */}
          <p className="mt-5 text-center text-xs" style={{ color: 'var(--cp-text-muted)' }}>
            {isLogin ? (
              <>
                {lang === 'km' ? 'មិនទាន់មានគណនីមែនទេ? ' : "Don't have an account yet? "}
                <Link
                  href="/register"
                  className="font-semibold text-indigo-400 transition hover:text-indigo-300"
                >
                  {lang === 'km' ? 'បង្កើតគណនីថ្មី' : 'Create one'}
                </Link>
              </>
            ) : (
              <>
                {lang === 'km' ? 'មានគណនីរួចហើយមែនទេ? ' : 'Already have an account? '}
                <Link
                  href="/login"
                  className="font-semibold text-indigo-400 transition hover:text-indigo-300"
                >
                  {lang === 'km' ? 'ចូលគណនី' : 'Sign in'}
                </Link>
              </>
            )}
          </p>
        </div>

        {/* Friendly Security Assurance Pill */}
        <div
          className="mt-3.5 flex items-center justify-center gap-2 text-center text-xs"
          style={{ color: 'var(--cp-text-muted)' }}
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
          <span>
            {lang === 'km'
              ? 'សុវត្ថិភាពខ្ពស់ · ការពារទិន្នន័យគណនីរបស់អ្នក ១០០%'
              : 'High Security · Your account data is 100% protected'}
          </span>
        </div>
      </main>

      {/* Public Compliance Footer */}
      <footer
        className="relative z-10 mx-auto flex w-full max-w-5xl flex-wrap items-center justify-center gap-4 pt-2 text-xs"
        style={{ color: 'var(--cp-text-muted)' }}
      >
        <span>© {new Date().getFullYear()} Studio Post</span>
        <Link href="/privacy" className="transition hover:text-[var(--cp-text)]">
          {lang === 'km' ? 'គោលការណ៍ឯកជនភាព' : 'Privacy'}
        </Link>
        <Link href="/terms" className="transition hover:text-[var(--cp-text)]">
          {lang === 'km' ? 'លក្ខខណ្ឌប្រើប្រាស់' : 'Terms'}
        </Link>
        <Link href="/data-deletion" className="transition hover:text-[var(--cp-text)]">
          {lang === 'km' ? 'ការលុបទិន្នន័យ' : 'Data Deletion'}
        </Link>
      </footer>
    </div>
  );
}
