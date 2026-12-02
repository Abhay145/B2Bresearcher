import type { CreateProspectInput } from '../validation/schemas.js';

export interface SampleProspectPreset extends CreateProspectInput {
  id: string;
  label: string;
}

/**
 * Sample input presets to help evaluators quickly populate the New Prospect form.
 * These are inputs only; research and outreach are always executed live via configured APIs.
 */
export const SAMPLE_PROSPECT_PRESETS: SampleProspectPreset[] = [
  {
    id: 'linear-karri',
    label: 'Linear — Product & Engineering Ops',
    fullName: 'Karri Saarinen',
    companyName: 'Linear',
    companyWebsite: 'https://linear.app',
    jobTitle: 'CEO & Co-Founder',
    productDescription:
      'Enterprise release-intelligence and automated engineering reliability reporting platform for fast-scaling software teams.',
    targetIndustryOrObjective: 'Enterprise SaaS expansion & engineering velocity',
  },
  {
    id: 'stripe-payments',
    label: 'Stripe — Global Revenue & Partnerships',
    fullName: 'Patrick Collison',
    companyName: 'Stripe',
    companyWebsite: 'https://stripe.com',
    jobTitle: 'CEO',
    productDescription:
      'Automated B2B revenue reconciliation and treasury forecasting telemetry for multi-currency enterprise platforms.',
    targetIndustryOrObjective: 'Global payments infrastructure & enterprise adoption',
  },
  {
    id: 'vercel-cloud',
    label: 'Vercel — Developer Experience',
    fullName: 'Guillermo Rauch',
    companyName: 'Vercel',
    companyWebsite: 'https://vercel.com',
    jobTitle: 'CEO',
    productDescription:
      'AI-assisted frontend security posture and edge observability tooling for enterprise web teams.',
    targetIndustryOrObjective: 'Enterprise cloud & AI developer workflows',
  },
];
