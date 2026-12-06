import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Lock, MessageSquare, ShieldCheck, Users, Video } from 'lucide-react';
import { ColdEmailCrowdHero } from '@/components/ui/cold-email-crowd-hero';

const features = [
  {
    icon: ShieldCheck,
    title: 'Explicit Contact Approval',
    description:
      'Strangers can never ring your screen. Only mutually accepted contacts can call, invite, or message you, with instant one-click blocking.',
  },
  {
    icon: Video,
    title: 'LiveKit Audio, Video & Screen Share',
    description:
      'Low-latency WebRTC media rooms with active speaker layout, device switching, mirror preview, and audio-only mode that never asks for your camera.',
  },
  {
    icon: MessageSquare,
    title: 'Real-Time Direct Chat',
    description:
      'Exchange instant messages with live typing indicators, read receipts, and multi-tab sync right alongside your voice and video rooms.',
  },
  {
    icon: Users,
    title: 'Private Group Rooms',
    description:
      'Invite multiple accepted contacts into a protected group room with configurable capacity limits and host-controlled termination.',
  },
];

const steps = [
  {
    num: '01',
    title: 'Create your private profile',
    detail: 'Sign up with secure HTTP-only cookie sessions and granular discoverability controls.',
  },
  {
    num: '02',
    title: 'Approve people you trust',
    detail: 'Search by display name or exact email and accept incoming contact requests.',
  },
  {
    num: '03',
    title: 'Chat or call with one click',
    detail: 'Start an audio call, HD video room, or real-time chat—with zero call recording.',
  },
];

export const LandingPage: React.FC = () => {
  return (
    <div className="min-h-screen overflow-x-hidden bg-[#f5f9f4] text-[#2f2d28]">
      <ColdEmailCrowdHero brand="Connectly" />

      {/* Features */}
      <section id="features" className="mx-auto max-w-6xl px-6 py-24">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-[#256b4c]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#2e7d5b]" />
            Built for calm, private communication
          </span>
          <h2 className="mt-3 font-serif text-4xl tracking-tight text-[#2f2d28] sm:text-5xl">
            Everything you need to connect—nothing noisy.
          </h2>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-2xl border border-[#37352f]/10 bg-white/90 p-7 shadow-[0_12px_32px_-18px_rgba(30,40,35,0.22)] transition-transform hover:-translate-y-0.5"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#e6f1eb] text-[#256b4c]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-5 text-lg font-semibold text-[#2f2d28]">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#54524c]">{f.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="border-y border-[#37352f]/10 bg-white/75 py-20">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="font-serif text-3xl tracking-tight text-[#2f2d28] sm:text-4xl">
            How Connectly works
          </h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {steps.map((s) => (
              <div
                key={s.num}
                className="rounded-2xl border border-[#37352f]/10 bg-[#f5f9f4] p-6"
              >
                <span className="font-mono text-xs font-medium text-[#256b4c]">{s.num}</span>
                <h3 className="mt-2 text-base font-semibold text-[#2f2d28]">{s.title}</h3>
                <p className="mt-1.5 text-sm text-[#54524c]">{s.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Privacy & CTA */}
      <section id="privacy" className="mx-auto max-w-6xl px-6 py-24">
        <div className="rounded-3xl border border-[#2e7d5b]/20 bg-gradient-to-br from-[#e6f1eb] via-white to-[#eef5e2] p-8 sm:p-12 shadow-[0_24px_48px_-24px_rgba(46,125,91,0.28)]">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-medium text-[#256b4c] border border-[#2e7d5b]/15">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Privacy-first architecture
              </div>
              <h2 className="mt-4 font-serif text-3xl tracking-tight text-[#2f2d28] sm:text-4xl">
                Your calls stay between you and your contacts.
              </h2>
              <ul className="mt-5 space-y-2.5 text-sm text-[#54524c]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#2e7d5b] shrink-0" aria-hidden="true" />
                  Zero audio, video, or screen-share recordings stored
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#2e7d5b] shrink-0" aria-hidden="true" />
                  Microphone &amp; camera requested only after you start or accept a call
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#2e7d5b] shrink-0" aria-hidden="true" />
                  Short-lived server-authorized room tokens &amp; HTTP-only cookie sessions
                </li>
              </ul>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3">
              <Link
                to="/register"
                className="inline-flex h-12 w-full sm:w-auto whitespace-nowrap items-center justify-center rounded-xl bg-[#2e7d5b] px-6 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_10px_24px_-10px_rgba(46,125,91,0.75)] transition-all hover:bg-[#256b4c] hover:-translate-y-0.5"
              >
                Create free account
              </Link>
              <Link
                to="/login"
                className="inline-flex h-12 w-full sm:w-auto whitespace-nowrap items-center justify-center rounded-xl border border-[#37352f]/15 bg-white px-6 text-sm font-medium text-[#2f2d28] transition-colors hover:bg-[#eef5ec]"
              >
                Sign in
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#37352f]/10 py-8 text-center text-xs text-[#6b6a65]">
        Connectly · Private Audio, Video &amp; Chat
      </footer>
    </div>
  );
};
