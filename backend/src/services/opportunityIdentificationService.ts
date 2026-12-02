import type { IProspect, IResearchFinding } from '../models/index.js';
import { normalizeSourceUrl } from '../utils/urlUtils.js';
import {
  computeTransparentRelevanceScore,
  opportunityIdentificationAiSchema,
  type ResearchAnalysisAiOutput,
} from '../validation/schemas.js';
import { llmClient, type ILlmClient } from './llmClient.js';

export type TemporalBasis = 'recent' | 'stale' | 'undated';
export type OpportunityOutreachStrategy = 'direct_pitch' | 'internal_routing' | 'sensitive_advisory';

export interface ScoredOpportunityCandidate {
  title: string;
  supportingEvidence: string;
  businessImplication: string;
  whyItMattersToProspect: string;
  relevanceScore: number;
  scoreBreakdown: {
    recency: number;
    specificity: number;
    roleAlignment: number;
    productFit: number;
    rationale: string;
  };
  confidenceLevel: 'high' | 'medium' | 'low';
  supportingSourceUrls: string[];
  temporalBasis: TemporalBasis;
  recencyCapped: boolean;
  outreachStrategy: OpportunityOutreachStrategy;
  rank: number;
  selectedForOutreach: boolean;
}

const STALE_THRESHOLD_MS = 365 * 24 * 60 * 60 * 1000;

export function evaluateTemporalBasis(
  urls: string[],
  findingDatesByUrl: Map<string, string | null>,
  nowMs = Date.now()
): TemporalBasis {
  const validTimestamps: number[] = [];
  for (const url of urls) {
    const raw = findingDatesByUrl.get(url);
    if (!raw) continue;
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) {
      validTimestamps.push(parsed);
    }
  }
  if (validTimestamps.length === 0) return 'undated';
  const newest = Math.max(...validTimestamps);
  return nowMs - newest <= STALE_THRESHOLD_MS ? 'recent' : 'stale';
}

export interface OpportunityIdentificationResult {
  opportunities: ScoredOpportunityCandidate[];
  selectionReasoning: string;
}

export class OpportunityIdentificationService {
  constructor(private readonly ai: ILlmClient = llmClient) {}

  async identifyAndRankOpportunities(
    prospect: IProspect,
    analysis: ResearchAnalysisAiOutput,
    findings: Array<Pick<IResearchFinding, 'title' | 'description' | 'sourceUrl' | 'publicationDate' | 'sourceType' | 'relevanceToProspect'>>
  ): Promise<OpportunityIdentificationResult> {
    if (findings.length === 0) {
      return {
        opportunities: [],
        selectionReasoning: 'No verified research findings were available to derive outreach opportunities.',
      };
    }

    const allowedUrls = new Set(findings.map((f) => normalizeSourceUrl(f.sourceUrl)));
    const findingDatesByUrl = new Map(
      findings.map((f) => [normalizeSourceUrl(f.sourceUrl), f.publicationDate ?? null])
    );

    const sensitivityFlags = analysis.sensitivityFlags ?? [];
    const conflicts = analysis.conflictingInformation ?? [];

    const systemPrompt = `You are a B2B revenue strategy analyst.
Identify the strongest research-backed outreach opportunities from ONLY the verified findings provided.
SCORING RUBRIC (each criterion 0 to 25, integer):
- recency (0-25): 20-25 if dated within recent months; 10-19 if somewhat recent; 0-8 if undated or older than 12 months.
- specificity (0-25): 20-25 if tied to a concrete initiative, launch, funding, hiring surge, or executive statement; 0-9 if generic.
- roleAlignment (0-25): 20-25 if directly relevant to the prospect's job title/decision domain (or company leadership if title omitted); 0-8 if outside the prospect's functional remit.
- productFit (0-25): 20-25 if clearly connected to the seller's product/service or outreach objective (or general strategic value if omitted).

CRITICAL RULES:
1. Do NOT invent any URLs or facts not present in the findings.
2. Every opportunity must include at least one exact supportingSourceUrl from the provided findings.
3. If conflicting information or sensitive events (layoffs, restructuring, security incident, acquisition) are present, do NOT recommend celebratory or tone-deaf growth pitches around disputed or painful events.
4. Return 1 to 4 distinct, high-signal opportunities.`;

    const userPrompt = `Prospect & Seller Context:
- Prospect: ${prospect.fullName ?? 'Not specified'} (${prospect.jobTitle ?? 'Role not specified'})
- Company: ${prospect.companyName}
- Company Situation: ${analysis.companyOverview.currentSituation}
- Identified Challenges: ${JSON.stringify(analysis.businessChallenges)}
- Sensitivity Flags: ${JSON.stringify(sensitivityFlags)}
- Conflicting Facts Detected: ${JSON.stringify(conflicts)}
- Product/Service Being Sold: ${prospect.productDescription ?? 'Not specified'}
- Target Industry / Objective: ${prospect.targetIndustryOrObjective ?? 'Not specified'}

Verified Research Findings:
${JSON.stringify(
  findings.map((f) => ({
    title: f.title,
    sourceType: f.sourceType,
    publicationDate: f.publicationDate ?? 'Unavailable',
    sourceUrl: f.sourceUrl,
    description: f.description,
    relevanceToProspect: f.relevanceToProspect,
  })),
  null,
  2
)}

Return JSON matching:
{
  "opportunities": [
    {
      "title": "string",
      "supportingEvidence": "concrete factual evidence citing the finding",
      "businessImplication": "what this means operationally or strategically for the company",
      "whyItMattersToProspect": "why this prospect cares",
      "confidenceLevel": "high | medium | low",
      "supportingSourceUrls": ["exact URL from findings"],
      "scoreCriteria": {
        "recency": 0-25,
        "specificity": 0-25,
        "roleAlignment": 0-25,
        "productFit": 0-25,
        "rationale": "transparent explanation of the four sub-scores"
      }
    }
  ],
  "selectionReasoning": "why the top-ranked opportunity is the strongest outreach angle"
}`;

    const aiOutput = await this.ai.generateStructuredJson({
      systemPrompt,
      userPrompt,
      schema: opportunityIdentificationAiSchema,
      schemaName: 'OpportunityIdentificationAiOutput',
    });

    const filtered: ScoredOpportunityCandidate[] = aiOutput.opportunities
      .map((opp) => {
        const verifiedUrls = opp.supportingSourceUrls
          .map((u) => normalizeSourceUrl(u))
          .filter((u) => allowedUrls.has(u));

        if (verifiedUrls.length === 0) return null;

        const uniqueUrls = Array.from(new Set(verifiedUrls));
        const temporalBasis = evaluateTemporalBasis(uniqueUrls, findingDatesByUrl);
        let recencyScore = Math.max(0, Math.min(25, Math.round(opp.scoreCriteria.recency)));
        let recencyCapped = false;
        let rationale = opp.scoreCriteria.rationale;

        if (temporalBasis === 'undated' && recencyScore > 8) {
          recencyScore = 8;
          recencyCapped = true;
          rationale = `${rationale} [Temporal Guard: recency capped at 8/25 — supporting sources have no verified publication date.]`;
        } else if (temporalBasis === 'stale' && recencyScore > 6) {
          recencyScore = 6;
          recencyCapped = true;
          rationale = `${rationale} [Temporal Guard: recency capped at 6/25 — supporting sources are older than 12 months.]`;
        }

        const roleAlignment = Math.max(
          0,
          Math.min(25, Math.round(opp.scoreCriteria.roleAlignment))
        );
        const breakdown = {
          recency: recencyScore,
          specificity: Math.max(0, Math.min(25, Math.round(opp.scoreCriteria.specificity))),
          roleAlignment,
          productFit: Math.max(0, Math.min(25, Math.round(opp.scoreCriteria.productFit))),
          rationale,
        };

        const hasSensitiveContext = sensitivityFlags.some((f) =>
          [
            'layoffs_or_restructuring',
            'security_or_legal_incident',
            'conflicting_facts',
          ].includes(f)
        );
        const isRoleMismatch = Boolean(prospect.jobTitle?.trim()) && roleAlignment <= 8;
        const outreachStrategy: OpportunityOutreachStrategy = isRoleMismatch
          ? 'internal_routing'
          : hasSensitiveContext
            ? 'sensitive_advisory'
            : 'direct_pitch';

        return {
          title: opp.title,
          supportingEvidence: opp.supportingEvidence,
          businessImplication: opp.businessImplication,
          whyItMattersToProspect: opp.whyItMattersToProspect,
          relevanceScore: computeTransparentRelevanceScore(breakdown),
          scoreBreakdown: breakdown,
          confidenceLevel: temporalBasis === 'undated' && opp.confidenceLevel === 'high' ? 'medium' : opp.confidenceLevel,
          supportingSourceUrls: uniqueUrls,
          temporalBasis,
          recencyCapped,
          outreachStrategy,
          rank: 1,
          selectedForOutreach: false,
        };
      })
      .filter((item): item is ScoredOpportunityCandidate => item !== null)
      .sort((a, b) => b.relevanceScore - a.relevanceScore)
      .map((item, idx) => ({
        ...item,
        rank: idx + 1,
        selectedForOutreach: idx === 0,
      }));

    return {
      opportunities: filtered,
      selectionReasoning: aiOutput.selectionReasoning,
    };
  }
}

export const opportunityIdentificationService = new OpportunityIdentificationService();
