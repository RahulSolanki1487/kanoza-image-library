import { describe, expect, it } from 'vitest';
import { LIBRARY_NAME } from '../src/index.js';

describe('package entry', () => {
  it('exports the library name', () => {
    expect(LIBRARY_NAME).toBe('kanoza-image-library');
  });
});
