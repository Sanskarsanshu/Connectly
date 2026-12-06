import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ShieldCheck, Video } from 'lucide-react';
import { loginSchema, type LoginInput } from '@connectly/shared';
import { ApiClientError, authApi } from '@/lib/api';
import { useAuth } from '@/features/auth/useAuth';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export const LoginPage: React.FC = () => {
  const { setAuthData } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginInput) => {
    setServerError(null);
    try {
      const data = await authApi.login(values);
      setAuthData(data);
      navigate('/', { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to sign in. Please try again.');
      }
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas connectly-ambient px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Connectly home
        </Link>

        <div className="space-y-6 rounded-3xl border border-subtle bg-surface/95 p-8 shadow-soft backdrop-blur-md">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_10px_24px_-10px_rgba(46,125,91,0.75)]">
              <Video className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-4 font-serif text-3xl tracking-tight text-ink-primary">
              Sign in to Connectly
            </h1>
            <p className="mt-1.5 text-sm text-ink-secondary">
              Private audio, video &amp; chat with your approved contacts
            </p>
          </div>

          {serverError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-4" noValidate>
            <Input
              label="Email address"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              error={errors.email?.message}
              {...register('email')}
            />

            <Input
              label="Password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              error={errors.password?.message}
              {...register('password')}
            />

            <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>
              Sign in
            </Button>
          </form>

          <div className="rounded-xl border border-subtle bg-elevated/60 p-3 text-xs text-ink-muted flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-accent mt-0.5" aria-hidden="true" />
            <span>
              Calls are never recorded. Camera and microphone permissions are only requested when you
              join or start a call.
            </span>
          </div>

          <p className="text-center text-sm text-ink-secondary">
            New to Connectly?{' '}
            <Link to="/register" className="font-medium text-accent hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
