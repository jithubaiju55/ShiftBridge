'use client';

import React, { useState } from 'react';
import { signIn } from 'next-auth/react';

export default function SignInPage() {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setIsLoading(true);
    setError(null);

    try {
      const result = await signIn('email', {
        email,
        redirect: false,
        callbackUrl: '/dashboard',
      });

      if (result?.error) {
        if (result.error === 'AccessDenied') {
          setError('Access denied. You must be added by a manager to sign in.');
        } else {
          setError('Failed to send magic link. Please try again.');
        }
      } else {
        setIsSubmitted(true);
      }
    } catch (err) {
      console.error(err);
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0a0b] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#111113] border border-white/5 rounded-2xl p-8 relative overflow-hidden shadow-2xl">
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#f0c060] to-transparent opacity-50" />
        
        <div className="text-center mb-8">
          <h1 className="font-sans font-extrabold text-3xl tracking-tight text-white mb-2">
            Shift<span className="text-[#f0c060]">Bridge</span>
          </h1>
          <p className="text-sm text-[#8a8880] leading-relaxed">
            Staff scheduling and attendance intelligence for small businesses.
          </p>
        </div>

        {isSubmitted ? (
          <div className="text-center py-6">
            <div className="w-12 h-12 bg-emerald-500/10 text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-4 border border-emerald-500/20">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h2 className="text-white font-semibold text-lg mb-2">Check your email</h2>
            <p className="text-sm text-[#8a8880] leading-relaxed">
              We sent a magic link to <strong className="text-white font-medium">{email}</strong>.<br />Click the link to sign in instantly.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label htmlFor="email" className="block text-xs font-semibold text-[#8a8880] uppercase tracking-wider mb-2">
                Email Address
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                disabled={isLoading}
                className="w-full bg-[#18181c] border border-white/10 rounded-xl px-4 py-3 text-white placeholder-[#555452] focus:outline-none focus:border-[#f0c060] focus:ring-1 focus:ring-[#f0c060] transition duration-200"
              />
            </div>

            {error && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-3 text-center text-xs text-red-400 font-medium">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading || !email}
              className="w-full bg-[#f0c060] text-[#1a1000] font-semibold rounded-xl py-3 hover:bg-[#e08030] hover:text-white disabled:opacity-50 disabled:hover:bg-[#f0c060] disabled:hover:text-[#1a1000] transition duration-200 flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <svg className="animate-spin h-5 w-5 text-current" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Sending link...
                </>
              ) : (
                'Send magic link'
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
