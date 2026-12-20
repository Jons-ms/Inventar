import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase', () => ({ auth: {} }));
vi.mock('@/lib/env', () => ({ emulatorHost: '127.0.0.1', firebaseConfig: { projectId: 'x' }, useEmulators: false }));

const { normalizePastedLink } = await import('./authApi');

const link =
  'https://inventarchyk.firebaseapp.com/__/auth/action?apiKey=KEY&mode=signIn&oobCode=CODE&continueUrl=https://inventarchyk.web.app/auth/finish&lang=uk';

describe('normalizePastedLink', () => {
  it('приймає звичайне посилання з листа', () => {
    expect(new URL(normalizePastedLink(link)!).searchParams.get('oobCode')).toBe('CODE');
  });
  it('прибирає &amp; і обгортку google.com/url', () => {
    expect(new URL(normalizePastedLink(link.replace(/&/g, '&amp;'))!).searchParams.get('mode')).toBe('signIn');
    const wrapped = `https://www.google.com/url?q=${encodeURIComponent(link)}&sa=D`;
    expect(new URL(normalizePastedLink(wrapped)!).searchParams.get('oobCode')).toBe('CODE');
  });
  it('відкидає сміття', () => {
    expect(normalizePastedLink('привіт')).toBeNull();
    expect(normalizePastedLink('https://example.com/')).toBeNull();
  });
});
