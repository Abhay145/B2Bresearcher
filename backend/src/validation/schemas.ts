import { z } from 'zod';

const optionalTrimmedString = (max = 500) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined));

export const createProspectSchema = z.object({
  fullName: optionalTrimmedString(150),
  companyName: z
    .string({ required_error: 'Company name is required.' })
    .trim()
    .min(2, 'Company name must be at least 2 characters.')
    .max(150, 'Company name must be under 150 characters.')
    .refine(
      (val) => /[a-zA-Z0-9]/.test(val) && !/^(test|asdf|qwerty|n\/a|none|unknown)$/i.test(val),
      'Please enter a valid real company name.'
    ),
  companyWebsite: optionalTrimmedString(300),
  jobTitle: optionalTrimmedString(150),
  productDescription: optionalTrimmedString(1500),
  targetIndustryOrObjective: optionalTrimmedString(500),
});

export const startResearchSchema = createProspectSchema.extend({
  prospectId: optionalTrimmedString(100),
  forceRefresh: z.boolean().optional().default(false),
});

export const generateEmailSchema = z.object({
  opportunityId: optionalTrimmedString(100),
  guidance: optionalTrimmedString(600),
  pivotToAccountOutreach: z.boolean().optional().default(false),
  overrideDepartureGuardrail: z.boolean().optional().default(false),
});

export const updateDraftSchema = z
  .object({
    subject: z.string().trim().min(3, 'Subject must be at least 3 characters.').max(250).optional(),
    body: z.string().trim().min(20, 'Email body must be at least 20 characters.').max(5000).optional(),
    humanApproved: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.subject !== undefined || data.body !== undefined || data.humanApproved !== undefined,
    'Provide subject, body, or humanApproved to update the draft.'
  );

export const SOURCE_TYPES = [
  'official_website',
  'news',
  'press_release',
  'funding',
  'hiring',
  'product_launch',
  'partnership',
  'leadership',
  'interview',
  'role_profile',
  'other',
] as const;

export const TENURE_STATUSES = [
  'active',
  'departed_or_former',
  'role_changed',
  'unverified',
] as const;

export const ENTITY_STATUSES = [
  'verified_single_entity',
  'ambiguous_entities',
  'wrong_entity_dominant',
] as const;

export const SENSITIVITY_FLAGS = [
  'conflicting_facts',
  'layoffs_or_restructuring',
  'acquisition_or_merger',
  'security_or_legal_incident',
  'domain_redirect_acquired',
] as const;

export const researchAnalysisAiSchema = z.object({
  companyOverview: z.object({
    summary: z.string().min(10),
    industry: z.string().default('Unavailable'),
    headquartersOrMarkets: z.string().default('Unavailable'),
    currentSituation: z.string().min(10),
    informationConfidence: z.enum(['high', 'medium', 'low']),
  }),
  prospectProfile: z.object({
    name: z.string(),
    role: z.string(),
    roleFocus: z.string(),
    publicSignalsFound: z.boolean(),
    notes: z.string(),
    tenureStatus: z.enum(TENURE_STATUSES).default('unverified'),
    tenureEvidence: z.string().optional(),
  }),
  entityAssessment: z
    .object({
      status: z.enum(ENTITY_STATUSES).default('verified_single_entity'),
      quarantinedSources: z
        .array(
          z.object({
            url: z.string(),
            title: z.string().default(''),
            suspectedEntity: z.string().default('Unrelated namesake entity'),
            reason: z.string(),
          })
        )
        .default([]),
    })
    .default({
      status: 'verified_single_entity',
      quarantinedSources: [],
    }),
  sensitivityFlags: z.array(z.enum(SENSITIVITY_FLAGS)).default([]),
  classifiedDevelopments: z
    .array(
      z.object({
        sourceUrl: z.string().url(),
        title: z.string().min(3),
        description: z.string().min(10),
        publicationDate: z.string().nullable(),
        sourceType: z.enum(SOURCE_TYPES),
        relevanceToProspect: z.string().min(5),
        isRecent: z.boolean(),
      })
    )
    .default([]),
  businessChallenges: z.array(z.string()).default([]),
  conflictingInformation: z
    .array(
      z.object({
        topic: z.string(),
        description: z.string(),
        sourceUrls: z.array(z.string()),
      })
    )
    .default([]),
  dataSufficiency: z.object({
    sufficientForPersonalisedOutreach: z.boolean(),
    reason: z.string(),
  }),
});

export const scoreCriterionSchema = z.number().min(0).max(25);

export const opportunityIdentificationAiSchema = z.object({
  opportunities: z
    .array(
      z.object({
        title: z.string().min(5),
        supportingEvidence: z.string().min(10),
        businessImplication: z.string().min(10),
        whyItMattersToProspect: z.string().min(10),
        confidenceLevel: z.enum(['high', 'medium', 'low']),
        supportingSourceUrls: z.array(z.string().url()).min(1),
        scoreCriteria: z.object({
          recency: scoreCriterionSchema,
          specificity: scoreCriterionSchema,
          roleAlignment: scoreCriterionSchema,
          productFit: scoreCriterionSchema,
          rationale: z.string().min(10),
        }),
      })
    )
    .default([]),
  selectionReasoning: z.string().min(10),
});

export const emailDraftAiSchema = z.object({
  subject: z.string().min(4).max(200),
  openingSentence: z.string().min(10),
  referencedDevelopment: z.string().min(10),
  valueProposition: z.string().min(10),
  callToAction: z.string().min(5),
  body: z.string().min(30),
  supportingSourceUrls: z.array(z.string().url()).min(1),
});

export type CreateProspectInput = z.infer<typeof createProspectSchema>;
export type StartResearchInput = z.infer<typeof startResearchSchema>;
export type GenerateEmailInput = z.infer<typeof generateEmailSchema>;
export type UpdateDraftInput = z.infer<typeof updateDraftSchema>;
export type ResearchAnalysisAiOutput = z.infer<typeof researchAnalysisAiSchema>;
export type OpportunityIdentificationAiOutput = z.infer<typeof opportunityIdentificationAiSchema>;
export type EmailDraftAiOutput = z.infer<typeof emailDraftAiSchema>;

export function computeTransparentRelevanceScore(criteria: {
  recency: number;
  specificity: number;
  roleAlignment: number;
  productFit: number;
}): number {
  const clamp = (n: number) => Math.max(0, Math.min(25, Math.round(n)));
  return (
    clamp(criteria.recency) +
    clamp(criteria.specificity) +
    clamp(criteria.roleAlignment) +
    clamp(criteria.productFit)
  );
}
