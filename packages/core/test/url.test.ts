import { describe, expect, it } from 'vitest';
import { isAllowedImageUrl, titleFromUrl } from '../src/core/url.js';

describe('isAllowedImageUrl', () => {
  it.each([
    'https://cdn.example.com/a.jpg',
    'http://example.com/a.png',
    'blob:https://example.com/1234',
    'data:image/png;base64,AAAA',
    '/img/a.jpg',
    'img/a.jpg',
    '//cdn.example.com/a.jpg',
  ])('allows %s', (url) => expect(isAllowedImageUrl(url)).toBe(true));

  it.each([
    '',
    '   ',
    'javascript:alert(1)',
    ' JavaScript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'file:///etc/passwd',
    'ftp://example.com/a.jpg',
    'vbscript:msgbox(1)',
  ])('rejects %j', (url) => expect(isAllowedImageUrl(url)).toBe(false));
});

describe('titleFromUrl', () => {
  it('uses the file name without extension', () => {
    expect(titleFromUrl('https://x.com/a/beach-sunset.jpg?w=100#top')).toBe('beach-sunset');
  });
  it('decodes percent-encoding and tolerates bad encoding', () => {
    expect(titleFromUrl('https://x.com/caf%C3%A9.png')).toBe('café');
    expect(titleFromUrl('https://x.com/100%.png')).toBe('100%');
  });
  it('falls back for data URIs and empty paths', () => {
    expect(titleFromUrl('data:image/png;base64,AAAA')).toBe('image');
    expect(titleFromUrl('https://x.com/')).toBe('image');
  });
});
