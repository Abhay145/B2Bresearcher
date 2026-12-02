import { describe, expect, it } from 'vitest';
import {
  computeTransparentRelevanceScore,
  createProspectSchema,
  startResearchSchema,
} from '../validation/schemas.js';
import {
  normalizeCompanyName,
  normalizeWebsiteUrl,
} from '../utils/urlUtils.js';

describe('Input validation & URL security utilities', () => {
  it('accepts valid company-only prospect input without fullName', () => {
    const parsed = createProspectSchema.parse({
      companyName: 'Linear Systems Inc.',
      companyWebsite: 'linear.app',
    });

    expect(parsed.companyName).toBe('Linear Systems Inc.');
    expect(parsed.fullName).toBeUndefined();
    expect(normalizeWebsiteUrl(parsed.companyWebsite)).toBe('https://linear.app');
  });

  it('rejects placeholder or invalid company names', () => {
    expect(() => createProspectSchema.parse({ companyName: 'test' })).toThrow();
    expect(() => createProspectSchema.parse({ companyName: 'a' })).toThrow();
    expect(() => startResearchSchema.parse({ companyName: 'n/a' })).toThrow();
  });

  it('blocks private/internal hostnames and loopback IPs (SSRF protection)', () => {
    expect(() => normalizeWebsiteUrl('http://localhost:3000')).toThrow();
    expect(() => normalizeWebsiteUrl('http://127.0.0.1/admin')).toThrow();
    expect(() => normalizeWebsiteUrl('http://169.254.169.254/latest/meta-data')).toThrow();
    expect(() => normalizeWebsiteUrl('https://192.168.1.10')).toThrow();
  });

  it('normalizes company names consistently for deduplication', () => {
    expect(normalizeCompanyName('Stripe, Inc.')).toBe('stripe');
    expect(normalizeCompanyName('Acme Cloud Corp.')).toBe('acme cloud');
  });

  it('computes transparent 0-100 relevance score from bounded criteria', () => {
    expect(
      computeTransparentRelevanceScore({
        recency: 24,
        specificity: 22,
        roleAlignment: 18,
        productFit: 20,
      })
    ).toBe(84);

    // Clamps out-of-range values
    expect(
      computeTransparentRelevanceScore({
        recency: 40,
        specificity: -5,
        roleAlignment: 25,
        productFit: 10,
      })
    ).toBe(60);
  });
});
