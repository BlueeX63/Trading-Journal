import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useApp } from '../hooks/useApp.jsx';
import { BrandMark } from '../layouts/AppLayout.jsx';

export default function AuthPage() {
  const [mode, setMode] = useState('login'); // 'login' | 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { login, signup, storageMode } = useApp();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        navigate('/', { replace: true });
      } else {
        const res = await signup(email, password, fullName);
        if (res.confirmation_required) {
          setInfo('Account created. Check your email to confirm your address before signing in.');
          setMode('login');
        } else {
          navigate('/', { replace: true });
        }
      }
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg text-ink grid lg:grid-cols-12">
      {/* Editorial Brand Column */}
      <div className="hidden lg:flex lg:col-span-7 border-r border-line bg-sidebar flex-col justify-between p-12 relative overflow-hidden">
        <BrandMark />

        <div className="max-w-lg">
          <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-gold mb-4">
            Personal Forex Execution Terminal
          </div>
          <h1 className="font-ui text-[38px] font-medium leading-[1.12] tracking-[-0.025em] text-ink">
            Trade with intention.
            <br />
            Review with precision.
          </h1>
          <p className="text-[13.5px] text-muted mt-5 leading-relaxed max-w-md">
            Structured Smart Money Concepts journaling, single-source-of-truth financial analytics,
            behavioural discipline tracking, and private chart archiving — built for serious
            discretionary traders.
          </p>

          <div className="mt-10 grid grid-cols-3 border-t border-line pt-6 gap-6">
            <div>
              <div className="font-fin text-[18px] text-ink">EJ-000001</div>
              <div className="text-[11px] text-muted mt-0.5">Sequential Trade IDs</div>
            </div>
            <div>
              <div className="font-fin text-[18px] text-ink">RLS</div>
              <div className="text-[11px] text-muted mt-0.5">Owner-Only Privacy</div>
            </div>
            <div>
              <div className="font-fin text-[18px] text-ink">Real R:R</div>
              <div className="text-[11px] text-muted mt-0.5">Zero Fake Metrics</div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] font-mono text-muted border-t border-line pt-4">
          <span>EDGE JOURNAL · v1.0</span>
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-profit" />
            {storageMode === 'supabase' ? 'Supabase Auth + RLS Active' : 'Authenticated Local Storage Mode'}
          </span>
        </div>
      </div>

      {/* Form Column */}
      <div className="lg:col-span-5 flex flex-col justify-center items-center p-6 sm:p-12">
        <div className="w-full max-w-[360px]">
          <div className="lg:hidden mb-8">
            <BrandMark />
          </div>

          <div className="mb-6">
            <h2 className="text-[20px] font-medium tracking-tight text-ink">
              {mode === 'login' ? 'Sign in to your ledger' : 'Create your trading journal'}
            </h2>
            <p className="text-[12.5px] text-muted mt-1">
              {mode === 'login'
                ? 'Access your personal executions, analytics, and reviews.'
                : 'Private by default. Only you can access your records.'}
            </p>
          </div>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 border border-line bg-surface p-0.5 rounded-xs mb-6">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className={`py-1.5 text-[12px] font-medium rounded-xs transition-colors ${
                mode === 'login' ? 'bg-elevated text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('signup'); setError(''); }}
              className={`py-1.5 text-[12px] font-medium rounded-xs transition-colors ${
                mode === 'signup' ? 'bg-elevated text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="mb-4 border border-loss/50 bg-loss/10 px-3 py-2 text-[12px] text-loss rounded-xs">
              {error}
            </div>
          )}
          {info && (
            <div className="mb-4 border border-profit/50 bg-profit/10 px-3 py-2 text-[12px] text-profit rounded-xs">
              {info}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="ej-label">Full Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Morgan"
                  required
                  className="ej-input h-9"
                />
              </div>
            )}

            <div>
              <label className="ej-label">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="trader@domain.com"
                required
                autoComplete="email"
                className="ej-input h-9"
              />
            </div>

            <div>
              <label className="ej-label">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                className="ej-input h-9"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="ej-btn-primary w-full h-9 mt-2"
            >
              <span>{submitting ? 'Authenticating…' : mode === 'login' ? 'Enter Workspace' : 'Create Journal'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>

          <p className="mt-6 text-[11px] text-muted leading-relaxed">
            {storageMode === 'local'
              ? 'Running in local persistence mode. Add SUPABASE_URL and SUPABASE_ANON_KEY to .env to connect Supabase PostgreSQL and private Storage.'
              : 'Connected to Supabase PostgreSQL with Row Level Security enabled.'}
          </p>
        </div>
      </div>
    </div>
  );
}
