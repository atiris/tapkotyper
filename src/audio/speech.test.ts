import { describe, expect, it } from 'vitest';
import { pickVoice } from './speech';

describe('voice picker', () => {
  const voices = [
    { name: 'en-online', lang: 'en-US', localService: false },
    { name: 'sk-online', lang: 'sk-SK', localService: false },
    { name: 'en-local', lang: 'en_GB', localService: true },
  ];

  it('takes the local voice of the language, not an online one before it', () => {
    expect(pickVoice(voices, 'en')?.name).toBe('en-local');
  });

  it('has none when the language has only online voices', () => {
    expect(pickVoice(voices, 'sk')).toBeNull();
  });

  it('has none for a language without voices', () => {
    expect(pickVoice(voices, 'de')).toBeNull();
  });
});
