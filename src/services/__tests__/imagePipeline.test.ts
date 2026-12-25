import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearPaperTextureCacheForTests, loadPaperTextureImage } from '../imagePipeline';

describe('loadPaperTextureImage', () => {
  afterEach(() => {
    clearPaperTextureCacheForTests();
    vi.unstubAllGlobals();
  });

  it('returns null immediately for smooth (none) texture', async () => {
    expect(await loadPaperTextureImage('none')).toBeNull();
  });

  it('does not permanently cache failed texture loads and retries once available', async () => {
    let attempt = 0;
    class MockImage {
      decoding = '';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        attempt += 1;
        if (attempt === 1) {
          queueMicrotask(() => this.onerror?.());
        } else {
          queueMicrotask(() => this.onload?.());
        }
      }
    }

    vi.stubGlobal('Image', MockImage);

    // First attempt fails (e.g., briefly offline) -> returns null gracefully
    expect(await loadPaperTextureImage('parchment')).toBeNull();
    // Second attempt retries instead of staying poisoned at null
    const loaded = await loadPaperTextureImage('parchment');
    expect(loaded).not.toBeNull();
    expect(attempt).toBe(2);
    // Subsequent call reuses cached image without refetching
    const cached = await loadPaperTextureImage('parchment');
    expect(cached).toBe(loaded);
    expect(attempt).toBe(2);
  });
});
