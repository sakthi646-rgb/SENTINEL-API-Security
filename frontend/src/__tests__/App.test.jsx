import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import App from '../App';

describe('SENTINEL Frontend Boot, Router v7 & Auth Views', () => {
  beforeEach(() => {
    sessionStorage.setItem('sentinel_intro_shown_v1', '1');
    localStorage.clear();
  });

  it('renders SENTINEL Crimson Green split-screen login gateway when unauthenticated', async () => {
    window.history.pushState({}, '', '/dashboard');
    render(<App />);
    expect(await screen.findByText(/Sign In to SENTINEL/i)).toBeInTheDocument();
    expect(screen.getByText(/Secure\. Monitor\. Protect\./i)).toBeInTheDocument();
    expect(screen.getByText(/Autonomous API Perimeter Defense/i)).toBeInTheDocument();
  });

  it('renders password recovery route cleanly via React Router v7', async () => {
    window.history.pushState({}, '', '/forgot-password');
    render(<App />);
    expect(await screen.findByText(/Password Recovery/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Issue Reset Token/i })).toBeInTheDocument();
  });

  it('validates password strength interactively on Register page', async () => {
    window.history.pushState({}, '', '/register');
    render(<App />);
    expect(await screen.findByText(/Operator Registration/i)).toBeInTheDocument();

    const submitBtn = screen.getByRole('button', { name: /Register Account/i });
    expect(submitBtn).toBeDisabled();

    const pwdInputs = document.querySelectorAll('input[type="password"]');
    fireEvent.change(pwdInputs[0], { target: { value: 'StrongPass@2026!' } });
    fireEvent.change(pwdInputs[1], { target: { value: 'StrongPass@2026!' } });
    expect(submitBtn).not.toBeDisabled();
  });
});
