import React, { useEffect, useState } from 'react';
import {
  Lock,
  Mail,
  ArrowRight,
  Eye,
  EyeOff,
  AlertCircle
} from 'lucide-react';
import { authenticateStaffMember } from '../../services/authService';

export default function LoginScreen({ onLogin, sessionError = '' }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (sessionError) setError(sessionError);
  }, [sessionError]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setIsLoading(true);
    try {
      const { profile, error: authErr } = await authenticateStaffMember(cleanEmail, password);
      if (!profile) {
        setError(authErr || 'Invalid email address or password.');
        return;
      }

      onLogin(profile);
    } catch (err) {
      setError(err?.message || 'Unable to verify credentials. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="h-[100dvh] w-full min-w-0 flex flex-col md:flex-row bg-neutral-950 text-white select-none overflow-hidden font-sans">


      {/* Right Column: Authentication Form & One-Click Demo Role Pickers */}
      <div className="flex-1 flex flex-col justify-center px-6 sm:px-12 lg:px-16 bg-neutral-950 overflow-y-auto py-10">
        <div className="w-full max-w-md mx-auto space-y-6">
          {/* Mobile Logo Header */}
          <div className="flex md:hidden items-center justify-center pb-4 border-b border-neutral-800">
            <img
              src="./logo-dark.png"
              alt="Al Bazzam Facilities Management Group"
              className="h-14 w-auto max-w-[260px] object-contain"
            />
          </div>

          <div className="space-y-4">
            <div className="hidden md:block pb-1">
              <img
                src="./logo-dark.png"
                alt="Al Bazzam Facilities Management Group"
                className="h-14 lg:h-16 w-auto max-w-[280px] object-contain"
              />
            </div>
            <h2 className="text-2xl font-bold text-white tracking-tight">
              Sign in to your corporate account
            </h2>
            <p className="text-xs text-neutral-400">
              Sign in with the email and password provisioned for your staff account.
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4 text-sm">
            {error && (
              <div className="p-3 rounded bg-rose-950/50 border border-rose-800 text-rose-300 flex items-center gap-2 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="font-semibold text-xs font-mono uppercase text-neutral-300 block mb-1.5">
                Corporate Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-3 text-neutral-400" />
                <input
                  type="email"
                  required
                  placeholder="name@albazzam.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-neutral-900 border border-neutral-800 rounded text-white placeholder-neutral-500 focus:outline-none focus:border-neutral-700"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold text-xs font-mono uppercase text-neutral-300 block mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3 top-3 text-neutral-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-10 py-2 bg-neutral-900 border border-neutral-800 rounded text-white placeholder-neutral-500 focus:outline-none focus:border-neutral-700"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-neutral-400 hover:text-white"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs text-neutral-400">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" defaultChecked className="rounded border-neutral-700 bg-neutral-900 text-emerald-500 accent-emerald-500" />
                <span>Remember this workstation</span>
              </label>
              <span>Password reset is managed by your administrator.</span>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded shadow-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-50 text-sm"
            >
              <span>{isLoading ? 'Verifying Credentials...' : 'Sign In to Workspace'}</span>
              {!isLoading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

        </div>
      </div>
    </div>
  );
}
