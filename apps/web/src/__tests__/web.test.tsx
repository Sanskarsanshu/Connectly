import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { IncomingCallModal } from '@/features/calls/IncomingCallModal';
import { LoginPage } from '@/pages/LoginPage';
import { useCallStore } from '@/store/useCallStore';

function renderWithProviders(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Connectly frontend core UI', () => {
  beforeEach(() => {
    useCallStore.getState().clearCallOverlays();
  });

  it('validates login form inputs before submitting', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />);

    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText(/enter a valid email address/i)).toBeInTheDocument();
  });

  it('renders incoming call modal without accessing camera or microphone before user action', () => {
    const getUserMediaSpy = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: getUserMediaSpy },
    });

    useCallStore.getState().setIncomingCall({
      caller: {
        id: '507f1f77bcf86cd799439011',
        name: 'Alice Mercer',
        avatarUrl: null,
        status: 'active',
        lastSeenAt: null,
      },
      call: {
        id: '507f1f77bcf86cd799439022',
        roomName: 'call_test_room',
        title: null,
        createdBy: '507f1f77bcf86cd799439011',
        callType: 'video',
        scope: 'direct',
        status: 'ringing',
        maxParticipants: 2,
        participants: [],
        startedAt: null,
        endedAt: null,
        durationSeconds: null,
        createdAt: new Date().toISOString(),
      },
    });

    renderWithProviders(<IncomingCallModal />);

    expect(screen.getByText('Alice Mercer')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /accept/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /decline/i })).toBeInTheDocument();
    expect(getUserMediaSpy).not.toHaveBeenCalled();
  });
});
