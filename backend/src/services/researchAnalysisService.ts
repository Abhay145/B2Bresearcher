import type { IProspect } from '../models/index.js';
import { normalizeSourceUrl } from '../utils/urlUtils.js';
import {
  researchAnalysisAiSchema,
  type ResearchAnalysisAiOutput,
} from '../validation/schemas.js';
import { llmClient, type ILlmClient } from './llmClient.js';
import type { CollectedResearchBundle } from './researchService.js';

export class ResearchAnalysisService {
  constructor(private readonly ai: ILlmClient = llmClient) {}

  async analyseResearch(
    prospect: IProspect,
    bundle: CollectedResearchBundle
  ): Promise<ResearchAnalysisAiOutput> {
    if (bundle.rawResults.length === 0) {
      return {
        companyOverview: {
          summary: `No verifiable public sources were retrieved for ${prospect.companyName}.`,
          industry: 'Unavailable',
          headquartersOrMarkets: 'Unavailable',
          currentSituation: 'Public information could not be retrieved from search results.',
          informationConfidence: 'low',
        },
        prospectProfile: {
          name: prospect.fullName ?? 'Not specified',
          role: prospect.jobTitle ?? 'Not specified',
          roleFocus: 'Unavailable due to insufficient public research results.',
          publicSignalsFound: false,
          notes: 'No verifiable public records matched this prospect and company.',
          tenureStatus: 'unverified',
        },
        entityAssessment: {
          status: 'verified_single_entity',
          quarantinedSources: [],
        },
        sensitivityFlags: [],
        classifiedDevelopments: [],
        businessChallenges: [],
        conflictingInformation: [],
        dataSufficiency: {
          sufficientForPersonalisedOutreach: false,
          reason: `No verifiable public web results were found for "${prospect.companyName}".`,
        },
      };
    }

    const allowedUrls = new Set(bundle.rawResults.map((r) => normalizeSourceUrl(r.url)));

    const systemPrompt = `You are a senior B2B sales intelligence analyst.
Your job is to analyse ONLY the provided public search snippets and website metadata.
CRITICAL GROUNDING & EDGE-CASE RULES:
1. NEVER fabricate developments, publication dates, statistics, funding amounts, or company facts.
2. If a publication date is missing in the provided source item, set "publicationDate" to null.
3. Every item in "classifiedDevelopments" MUST cite a "sourceUrl" copied verbatim from the provided sources.
4. ENTITY DISAMBIGUATION: Watch closely for homonyms or unrelated companies sharing the name "${prospect.companyName}". Quarantine any off-target namesake URLs in "entityAssessment.quarantinedSources" and NEVER include quarantined URLs in "classifiedDevelopments". Set entityAssessment.status to "wrong_entity_dominant" if the majority of results belong to a different entity, or "ambiguous_entities" if mixed.
5. PROSPECT TENURE CHECK: If a named individual was provided, check snippets for signs they left the company, stepped down, or moved to another firm ("former", "left", "joined ..."). Set "prospectProfile.tenureStatus" accurately ('active' | 'departed_or_former' | 'role_changed' | 'unverified').
6. SENSITIVITY & CONFLICTS: Note contradictions across sources in "conflictingInformation", and flag sensitive contexts in "sensitivityFlags" ('conflicting_facts', 'layoffs_or_restructuring', 'acquisition_or_merger', 'security_or_legal_incident', 'domain_redirect_acquired').
7. Set "dataSufficiency.sufficientForPersonalisedOutreach" to false if sources are too thin, belong mostly to a wrong namesake entity, or contain zero concrete verified developments.
8. Return valid JSON matching the exact requested structure.`;

    const serializedSources = bundle.rawResults.map((item, idx) => ({
      index: idx + 1,
      title: item.title,
      url: item.url,
      publishedDate: item.publishedDate,
      domain: item.sourceDomain,
      snippet: item.snippet.slice(0, 700),
    }));

    const userPrompt = `Analyse the following prospect and collected public research sources.

Prospect Context:
- Full Name: ${prospect.fullName ?? 'Not provided (company-only research)'}
- Company Name: ${prospect.companyName}
- Website: ${bundle.websiteUrl ?? 'Not identified'}
- Website Reachable: ${bundle.websiteMetadata ? String(bundle.websiteMetadata.reachable) : 'Not checked'}
${bundle.websiteMetadata?.redirectedToDomain ? `- Cross-Domain Redirect Detected: Redirects to ${bundle.websiteMetadata.redirectedToDomain} (${bundle.websiteMetadata.redirectedToUrl ?? ''})` : ''}
${bundle.ambiguousDomainsDetected ? `- Competing Candidate Domains Found: ${JSON.stringify(bundle.candidateDomains ?? [])}` : ''}
- Job Title: ${prospect.jobTitle ?? 'Not provided'}
- Product/Service Being Sold: ${prospect.productDescription ?? 'Not provided'}
- Target Industry / Outreach Objective: ${prospect.targetIndustryOrObjective ?? 'Not provided'}

Collected Sources (${serializedSources.length}):
${JSON.stringify(serializedSources, null, 2)}

Return JSON with this exact schema:
{
  "companyOverview": {
    "summary": "string (factual summary grounded in sources)",
    "industry": "string (or 'Unavailable')",
    "headquartersOrMarkets": "string (or 'Unavailable')",
    "currentSituation": "string (concise synthesis of current momentum/status)",
    "informationConfidence": "high | medium | low"
  },
  "prospectProfile": {
    "name": "string",
    "role": "string",
    "roleFocus": "string (what someone in this role cares about based on verified context)",
    "publicSignalsFound": boolean,
    "notes": "string (explicitly state if individual prospect signals were unavailable)",
    "tenureStatus": "active | departed_or_former | role_changed | unverified",
    "tenureEvidence": "optional quote or summary if departed or role changed"
  },
  "entityAssessment": {
    "status": "verified_single_entity | ambiguous_entities | wrong_entity_dominant",
    "quarantinedSources": [
      {
        "url": "exact URL belonging to an unrelated namesake company",
        "title": "source title",
        "suspectedEntity": "which unrelated entity this URL actually belongs to",
        "reason": "why it does not match the target company"
      }
    ]
  },
  "sensitivityFlags": ["conflicting_facts | layoffs_or_restructuring | acquisition_or_merger | security_or_legal_incident | domain_redirect_acquired"],
  "classifiedDevelopments": [
    {
      "sourceUrl": "exact URL from sources",
      "title": "concise finding title",
      "description": "factual description strictly supported by source",
      "publicationDate": "ISO/date string if present in source, else null",
      "sourceType": "official_website | news | press_release | funding | hiring | product_launch | partnership | leadership | interview | role_profile | other",
      "relevanceToProspect": "why this matters to the prospect/outreach",
      "isRecent": boolean
    }
  ],
  "businessChallenges": ["string"],
  "conflictingInformation": [
    {
      "topic": "string",
      "description": "string",
      "sourceUrls": ["string"]
    }
  ],
  "dataSufficiency": {
    "sufficientForPersonalisedOutreach": boolean,
    "reason": "clear explanation of why data is sufficient or insufficient"
  }
}`;

    const parsed = await this.ai.generateStructuredJson({
      systemPrompt,
      userPrompt,
      schema: researchAnalysisAiSchema,
      schemaName: 'ResearchAnalysisAiOutput',
    });

    // Enforce anti-hallucination URL filter, entity quarantine & date integrity
    const sourceDateMap = new Map(
      bundle.rawResults.map((r) => [normalizeSourceUrl(r.url), r.publishedDate])
    );

    const rawEntityAssessment = parsed.entityAssessment ?? {
      status: 'verified_single_entity' as const,
      quarantinedSources: [],
    };
    const quarantinedSources = (rawEntityAssessment.quarantinedSources ?? [])
      .filter((q) => allowedUrls.has(normalizeSourceUrl(q.url)))
      .map((q) => ({
        ...q,
        url: normalizeSourceUrl(q.url),
      }));
    const quarantinedUrlSet = new Set(quarantinedSources.map((q) => q.url));

    const verifiedDevelopments = (parsed.classifiedDevelopments ?? [])
      .filter((dev) => {
        const norm = normalizeSourceUrl(dev.sourceUrl);
        return allowedUrls.has(norm) && !quarantinedUrlSet.has(norm);
      })
      .map((dev) => {
        const normalizedUrl = normalizeSourceUrl(dev.sourceUrl);
        const rawDate = sourceDateMap.get(normalizedUrl) ?? null;
        return {
          ...dev,
          sourceUrl: normalizedUrl,
          publicationDate: rawDate ? dev.publicationDate ?? rawDate : null,
        };
      });

    const flagSet = new Set(parsed.sensitivityFlags ?? []);
    if ((parsed.conflictingInformation ?? []).length > 0) {
      flagSet.add('conflicting_facts');
    }
    if (bundle.websiteMetadata?.redirectedToDomain) {
      flagSet.add('domain_redirect_acquired');
    }

    const wrongEntityDominant = rawEntityAssessment.status === 'wrong_entity_dominant';
    let dataSufficiency = parsed.dataSufficiency;

    if (wrongEntityDominant || verifiedDevelopments.length === 0) {
      const entityAmbiguityNote =
        quarantinedSources.length > 0 || wrongEntityDominant
          ? `Entity ambiguity detected: ${quarantinedSources.length} retrieved source(s) were quarantined as unrelated namesake entities. Pin an exact companyWebsite to isolate "${prospect.companyName}".`
          : undefined;
      dataSufficiency = {
        sufficientForPersonalisedOutreach: false,
        reason:
          entityAmbiguityNote ??
          parsed.dataSufficiency.reason ??
          'No verifiable source-backed company developments could be confirmed.',
      };
    }

    return {
      ...parsed,
      prospectProfile: {
        ...parsed.prospectProfile,
        tenureStatus: parsed.prospectProfile.tenureStatus ?? 'unverified',
      },
      entityAssessment: {
        status:
          quarantinedSources.length > 0 && rawEntityAssessment.status === 'verified_single_entity'
            ? 'ambiguous_entities'
            : rawEntityAssessment.status,
        quarantinedSources,
      },
      sensitivityFlags: Array.from(flagSet),
      classifiedDevelopments: verifiedDevelopments,
      dataSufficiency,
    };
  }
}

export const researchAnalysisService = new ResearchAnalysisService();
