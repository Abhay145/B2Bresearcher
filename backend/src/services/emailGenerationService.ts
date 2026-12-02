import type { IOutreachOpportunity, IProspect } from '../models/index.js';
import { normalizeSourceUrl } from '../utils/urlUtils.js';
import { emailDraftAiSchema, type EmailDraftAiOutput } from '../validation/schemas.js';
import { llmClient, type ILlmClient } from './llmClient.js';

export type DraftOutreachStrategy =
  | 'direct_pitch'
  | 'internal_routing'
  | 'account_level_pivot'
  | 'sensitive_advisory';

export interface GeneratedEmailWithGuardrails extends EmailDraftAiOutput {
  temporalBasis: 'recent' | 'stale' | 'undated';
  outreachStrategy: DraftOutreachStrategy;
  safetyWarnings: string[];
  accountLevelPivot: boolean;
}

const BANNED_GENERIC_PHRASES = [
  'i hope this email finds you well',
  'hope this finds you well',
  'i hope you are doing well',
  'i hope this note finds you well',
  'just reaching out',
  'touching base',
  'circle back',
  'game-changer',
  'game changer',
  'revolutionize',
  'synergy',
  'pick your brain',
];

const MISLEADING_RECENCY_PHRASES = [
  'recently',
  'just announced',
  'just launched',
  'just raised',
  'just opened',
  'this month',
  'this week',
  'past few weeks',
  'congrats on the recent',
  'newly launched',
];

export function findBannedGenericPhrases(text: string): string[] {
  const lower = text.toLowerCase();
  return BANNED_GENERIC_PHRASES.filter((phrase) => lower.includes(phrase));
}

export function findMisleadingRecencyPhrases(text: string): string[] {
  const lower = text.toLowerCase();
  return MISLEADING_RECENCY_PHRASES.filter((phrase) => lower.includes(phrase));
}

export class EmailGenerationService {
  constructor(private readonly ai: ILlmClient = llmClient) {}

  async generateEmailDraft(params: {
    prospect: IProspect;
    opportunity: Pick<
      IOutreachOpportunity,
      | 'title'
      | 'supportingEvidence'
      | 'businessImplication'
      | 'whyItMattersToProspect'
      | 'supportingSourceUrls'
      | 'temporalBasis'
      | 'outreachStrategy'
    >;
    companySummary?: string;
    guidance?: string;
    conflictingInformation?: Array<{
      topic: string;
      description: string;
      sourceUrls: string[];
    }>;
    sensitivityFlags?: string[];
    redirectedToDomain?: string;
    pivotToAccountOutreach?: boolean;
  }): Promise<GeneratedEmailWithGuardrails> {
    const {
      prospect,
      opportunity,
      companySummary,
      guidance,
      conflictingInformation = [],
      sensitivityFlags = [],
      redirectedToDomain,
      pivotToAccountOutreach = false,
    } = params;
    const allowedUrls = new Set(
      opportunity.supportingSourceUrls.map((u) => normalizeSourceUrl(u))
    );

    const temporalBasis = opportunity.temporalBasis ?? 'recent';
    const effectiveStrategy: DraftOutreachStrategy = pivotToAccountOutreach
      ? 'account_level_pivot'
      : opportunity.outreachStrategy ?? 'direct_pitch';

    const safetyWarnings: string[] = [];
    if (temporalBasis === 'undated') {
      safetyWarnings.push(
        'Supporting sources have no verified publication dates — framed without fake recency claims.'
      );
    } else if (temporalBasis === 'stale') {
      safetyWarnings.push(
        'Supporting sources are older than 12 months — framed around ongoing strategy rather than recent news.'
      );
    }
    if (effectiveStrategy === 'internal_routing') {
      safetyWarnings.push(
        `Role-signal mismatch detected for "${prospect.jobTitle ?? 'prospect'}" — switched to an internal routing / referral ask.`
      );
    }
    if (pivotToAccountOutreach) {
      safetyWarnings.push(
        `Pivoted away from departed/former individual (${prospect.fullName ?? 'prospect'}) to ${prospect.companyName} leadership.`
      );
    }
    if (conflictingInformation.length > 0) {
      safetyWarnings.push(
        `${conflictingInformation.length} cross-source discrepancy noted — verify disputed claims before sending.`
      );
    }
    if (
      sensitivityFlags.some((f) =>
        ['layoffs_or_restructuring', 'security_or_legal_incident'].includes(f)
      )
    ) {
      safetyWarnings.push(
        'Sensitive company context detected (restructuring or incident) — celebratory tone suppressed.'
      );
    }
    if (redirectedToDomain) {
      safetyWarnings.push(
        `Company domain redirects to ${redirectedToDomain} — verify parent/acquirer buying hierarchy.`
      );
    }

    const strategyDirectives: string[] = [];
    if (temporalBasis !== 'recent') {
      strategyDirectives.push(
        `TEMPORAL INTEGRITY RULE: The backing evidence is ${temporalBasis} (${
          temporalBasis === 'undated' ? 'no publication date' : 'older than 12 months'
        }). NEVER write "recently", "just announced", "just launched", "this month", "this week", or congratulate them on a "recent" event. Use evergreen operational framing instead.`
      );
    }
    if (effectiveStrategy === 'internal_routing') {
      strategyDirectives.push(
        `INTERNAL ROUTING STRATEGY: This opportunity has low direct alignment with "${
          prospect.jobTitle ?? 'the prospect'
        }". Do NOT pretend they personally own this workstream. Write a concise, respectful referral note asking if they can point you to the team lead owning this initiative.`
      );
    }
    if (pivotToAccountOutreach) {
      strategyDirectives.push(
        `ACCOUNT-LEVEL PIVOT: Public records suggest ${
          prospect.fullName ?? 'the named contact'
        } may no longer be in seat. Address "${
          prospect.companyName
        } leadership team" generally and DO NOT mention or address ${
          prospect.fullName ?? 'the former contact'
        }.`
      );
    }
    if (conflictingInformation.length > 0 || sensitivityFlags.length > 0) {
      strategyDirectives.push(
        `CONFLICT & SENSITIVITY GUARDRAIL: Conflicts=${JSON.stringify(
          conflictingInformation
        )}, SensitivityFlags=${JSON.stringify(sensitivityFlags)}${
          redirectedToDomain ? `, DomainRedirectsTo=${redirectedToDomain}` : ''
        }. Never assert disputed claims as settled truth, and avoid celebratory hype if layoffs, restructuring, or security incidents are flagged.`
      );
    }

    const systemPrompt = `You write crisp, credible, research-backed B2B cold outreach emails for enterprise sales reps.
STRICT WRITING RULES:
1. Ground every company claim ONLY in the provided opportunity evidence and summary. Never invent facts, metrics, dates, or mutual connections.
2. Conversational, concise, peer-level executive tone (typically 90–150 words in the body).
3. NO generic filler ("I hope this email finds you well", "touching base", "circle back", "game-changer", "synergy", etc.).
4. NO excessive flattery, no exaggerated promises, no invented familiarity.
5. Structure cleanly: personalised opening sentence -> genuine company development -> relevant problem/opportunity -> concise value proposition -> low-friction natural call to action (unless Strategy Directive specifies internal routing/referral or account-level pivot).
6. Return valid JSON matching the exact schema.`;

    const recipientGreetingName =
      pivotToAccountOutreach || !prospect.fullName
        ? `${prospect.companyName} team`
        : prospect.fullName.split(/\s+/)[0];

    const buildUserPrompt = (extraConstraint?: string) => `Generate ONE personalised outreach email draft.

Recipient & Context:
- Prospect Name: ${pivotToAccountOutreach ? 'Omitted (Account-level pivot to team/leadership)' : (prospect.fullName ?? 'Not specified (address team/leader professionally)')}
- Suggested Greeting Name: ${recipientGreetingName}
- Prospect Title: ${pivotToAccountOutreach ? 'Leadership / Relevant Functional Owner' : (prospect.jobTitle ?? 'Not specified')}
- Company: ${prospect.companyName}${redirectedToDomain ? ` (domain redirects to ${redirectedToDomain})` : ''}
- Company Summary: ${companySummary ?? 'Not provided'}
- Product/Service Being Sold: ${prospect.productDescription ?? 'Not specified — keep value proposition framed as a relevant strategic conversation without inventing product capabilities'}
- Outreach Objective: ${prospect.targetIndustryOrObjective ?? 'Initiate an exploratory conversation'}
- Outreach Strategy Mode: ${effectiveStrategy}
- Temporal Basis of Evidence: ${temporalBasis}
${strategyDirectives.length > 0 ? `- Mandatory Strategy Directives:\n  ${strategyDirectives.join('\n  ')}` : ''}
${guidance ? `- User Regeneration Guidance: ${guidance}` : ''}
${extraConstraint ? `- Mandatory Quality Fix: ${extraConstraint}` : ''}

Selected Outreach Opportunity:
- Title: ${opportunity.title}
- Supporting Evidence: ${opportunity.supportingEvidence}
- Business Implication: ${opportunity.businessImplication}
- Why It Matters to Prospect: ${opportunity.whyItMattersToProspect}
- Supporting Source URLs: ${JSON.stringify(opportunity.supportingSourceUrls)}

Return JSON:
{
  "subject": "short, specific, non-clickbait subject line",
  "openingSentence": "personalised opening sentence referencing the genuine development",
  "referencedDevelopment": "exact company development referenced",
  "valueProposition": "concise, grounded value proposition",
  "callToAction": "natural, low-pressure CTA",
  "body": "complete email body ready for human review (greeting through sign-off placeholder '[Your Name]')",
  "supportingSourceUrls": ["subset of Supporting Source URLs used"]
}`;

    let result = await this.ai.generateStructuredJson({
      systemPrompt,
      userPrompt: buildUserPrompt(),
      schema: emailDraftAiSchema,
      schemaName: 'EmailDraftAiOutput',
      temperature: 0.35,
    });

    const combinedText = `${result.subject} ${result.body}`;
    const bannedMatches = findBannedGenericPhrases(combinedText);
    const recencyMatches =
      temporalBasis !== 'recent' ? findMisleadingRecencyPhrases(combinedText) : [];

    if (bannedMatches.length > 0 || recencyMatches.length > 0) {
      const fixParts: string[] = [];
      if (bannedMatches.length > 0) {
        fixParts.push(`Remove generic clichés completely: ${bannedMatches.join(', ')}`);
      }
      if (recencyMatches.length > 0) {
        fixParts.push(
          `Remove misleading recency wording (${recencyMatches.join(', ')}) because backing sources are ${temporalBasis}; rewrite with evergreen strategic framing.`
        );
      }

      result = await this.ai.generateStructuredJson({
        systemPrompt,
        userPrompt: buildUserPrompt(fixParts.join(' ')),
        schema: emailDraftAiSchema,
        schemaName: 'EmailDraftAiOutput',
        temperature: 0.25,
      });
    }

    const verifiedUrls = result.supportingSourceUrls
      .map((u) => normalizeSourceUrl(u))
      .filter((u) => allowedUrls.has(u));

    return {
      ...result,
      supportingSourceUrls:
        verifiedUrls.length > 0 ? verifiedUrls : opportunity.supportingSourceUrls,
      temporalBasis,
      outreachStrategy: effectiveStrategy,
      safetyWarnings,
      accountLevelPivot: pivotToAccountOutreach,
    };
  }
}

export const emailGenerationService = new EmailGenerationService();
