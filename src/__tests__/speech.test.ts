import { describe, expect, it } from '@jest/globals';

import { plainForSpeech } from '@/lib/speech-text';

describe('plainForSpeech', () => {
  it('removes markdown so the voice does not read symbols', () => {
    expect(plainForSpeech('**Product Rule**: `(uv)\'` = u\'v + uv\'\n- first\n- second')).toBe("Product Rule: (uv)' = u'v + uv' first second");
  });

  it('drops code blocks', () => {
    expect(plainForSpeech('Here:\n```sql\nSELECT 1;\n```\nDone')).toBe('Here: Done');
  });
});
