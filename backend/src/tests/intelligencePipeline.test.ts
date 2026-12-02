import { describe, expect, it, vi } from 'vitest';
import type { IProspect } from '../models/index.js';
import {
  EmailGenerationService,
  findBannedGenericPhrases,
  findMisleadingRecencyPhrases,
} from '../services/emailGenerationService.js';
import { OpportunityIdentificationService } from '../services/opportunityIdentificationService.js';
import { ResearchAnalysisService } from '../services/researchAnalysisService.js';
import { ResearchService } from '../services/researchService.js';
import { searchProviderService } from '../services/searchProviderService.js';
import type { ILlmClient } from '../services/llmClient.js';

const mockProspect = {
  _id: '507f1f77bcf86cd799439011',
  fullName: 'Karri Saarinen',
  companyName: 'Linear',
  normalizedCompanyName: 'linear',
  companyWebsite: 'https://linear.app',
  jobTitle: 'CEO',
  productDescription: 'Automated release reliability intelligence',
  targetIndustryOrObjective: 'Engineering velocity',
} as unknown as IProspect;

describe('AI intelligence pipeline services', () => {
  it('returns insufficient data cleanly when zero public search results exist', async () => {
    const fakeAi: ILlmClient = {
      generateStructuredJson: vi.fn(),
    };
    const service = new ResearchAnalysisService(fakeAi);

    const result = await service.analyseResearch(mockProspect, {
      websiteUrl: undefined,
      rawResults: [],
      queriesExecuted: ['"Linear" news'],
      queryErrors: [],
      prospectSignalsCount: 0,
    });

    expect(fakeAi.generateStructuredJson).not.toHaveBeenCalled();
    expect(result.dataSufficiency.sufficientForPersonalisedOutreach).toBe(false);
    expect(result.classifiedDevelopments).toHaveLength(0);
  });

  it('filters out hallucinated URLs and preserves missing publication dates', async () => {
    const fakeAi: ILlmClient = {
      generateStructuredJson: vi.fn().mockResolvedValue({
        companyOverview: {
          summary: 'Linear builds product planning software for software teams.',
          industry: 'Developer Tools',
          headquartersOrMarkets: 'Global',
          currentSituation: 'Expanding enterprise adoption.',
          informationConfidence: 'high',
        },
        prospectProfile: {
          name: 'Karri Saarinen',
          role: 'CEO',
          roleFocus: 'Product quality and enterprise scale',
          publicSignalsFound: true,
          notes: 'Public interview found.',
        },
        classifiedDevelopments: [
          {
            sourceUrl: 'https://linear.app/blog/enterprise-release',
            title: 'Enterprise workflow launch',
            description: 'Launched new enterprise security and planning features.',
            publicationDate: '2026-01-15', // Should be cleared to null because source had no date
            sourceType: 'product_launch',
            relevanceToProspect: 'Directly aligned with CEO product roadmap.',
            isRecent: true,
          },
          {
            sourceUrl: 'https://fabricated-source.example.com/fake',
            title: 'Fabricated news',
            description: 'Should be stripped by anti-hallucination guard.',
            publicationDate: '2026-02-01',
            sourceType: 'news',
            relevanceToProspect: 'None',
            isRecent: true,
          },
        ],
        businessChallenges: ['Scaling enterprise governance without slowing teams'],
        conflictingInformation: [],
        dataSufficiency: {
          sufficientForPersonalisedOutreach: true,
          reason: 'Verified official blog launch available.',
        },
      }),
    };

    const service = new ResearchAnalysisService(fakeAi);
    const analysis = await service.analyseResearch(mockProspect, {
      websiteUrl: 'https://linear.app',
      rawResults: [
        {
          title: 'Enterprise release',
          url: 'https://linear.app/blog/enterprise-release',
          snippet: 'New enterprise workflow capabilities announced on the official blog.',
          publishedDate: null,
          sourceDomain: 'linear.app',
          queryUsed: 'site:linear.app blog',
        },
      ],
      queriesExecuted: ['site:linear.app blog'],
      queryErrors: [],
      prospectSignalsCount: 1,
    });

    expect(analysis.classifiedDevelopments).toHaveLength(1);
    expect(analysis.classifiedDevelopments[0].sourceUrl).toBe(
      'https://linear.app/blog/enterprise-release'
    );
    expect(analysis.classifiedDevelopments[0].publicationDate).toBeNull();
  });

  it('ranks opportunities by deterministic transparent score breakdown', async () => {
    const fakeAi: ILlmClient = {
      generateStructuredJson: vi.fn().mockResolvedValue({
        opportunities: [
          {
            title: 'Lower-priority hiring signal',
            supportingEvidence: 'Hiring 3 enterprise account executives.',
            businessImplication: 'Expanding enterprise GTM motion.',
            whyItMattersToProspect: 'Supports revenue growth.',
            confidenceLevel: 'medium',
            supportingSourceUrls: ['https://linear.app/careers'],
            scoreCriteria: {
              recency: 12,
              specificity: 12,
              roleAlignment: 10,
              productFit: 10,
              rationale: 'Moderate relevance.',
            },
          },
          {
            title: 'Enterprise release governance launch',
            supportingEvidence: 'Blog post introducing enterprise release workflows.',
            businessImplication: 'Higher reliability expectations from large customers.',
            whyItMattersToProspect: 'Core to product leadership priorities.',
            confidenceLevel: 'high',
            supportingSourceUrls: ['https://linear.app/blog/enterprise-release'],
            scoreCriteria: {
              recency: 23,
              specificity: 24,
              roleAlignment: 22,
              productFit: 21,
              rationale: 'High recency and strong product alignment.',
            },
          },
        ],
        selectionReasoning: 'Product launch aligns directly with release reliability.',
      }),
    };

    const oppService = new OpportunityIdentificationService(fakeAi);
    const result = await oppService.identifyAndRankOpportunities(
      mockProspect,
      {
        companyOverview: {
          summary: 'Summary',
          industry: 'SaaS',
          headquartersOrMarkets: 'Global',
          currentSituation: 'Growing',
          informationConfidence: 'high',
        },
        prospectProfile: {
          name: 'Karri',
          role: 'CEO',
          roleFocus: 'Product',
          publicSignalsFound: true,
          notes: 'Notes',
        },
        classifiedDevelopments: [],
        businessChallenges: ['Enterprise reliability'],
        conflictingInformation: [],
        dataSufficiency: { sufficientForPersonalisedOutreach: true, reason: 'Good' },
      },
      [
        {
          title: 'Careers',
          description: 'Hiring roles',
          sourceUrl: 'https://linear.app/careers',
          publicationDate: '2026-01-15',
          sourceType: 'hiring',
          relevanceToProspect: 'Growth',
        },
        {
          title: 'Enterprise launch',
          description: 'New enterprise capabilities',
          sourceUrl: 'https://linear.app/blog/enterprise-release',
          publicationDate: '2026-02-10',
          sourceType: 'product_launch',
          relevanceToProspect: 'Direct fit',
        },
      ]
    );

    expect(result.opportunities).toHaveLength(2);
    expect(result.opportunities[0].rank).toBe(1);
    expect(result.opportunities[0].selectedForOutreach).toBe(true);
    expect(result.opportunities[0].relevanceScore).toBe(90);
    expect(result.opportunities[1].rank).toBe(2);
    expect(result.opportunities[1].relevanceScore).toBe(44);
  });

  it('detects and rewrites banned generic email phrases', async () => {
    const generateMock = vi
      .fn()
      .mockResolvedValueOnce({
        subject: 'Quick question on Linear enterprise launch',
        openingSentence: 'I hope this email finds you well.',
        referencedDevelopment: 'Linear enterprise release',
        valueProposition: 'Release reliability automation',
        callToAction: 'Open to a brief chat next week?',
        body: 'Hi Karri,\n\nI hope this email finds you well. Saw your enterprise launch.\n\nBest,\n[Your Name]',
        supportingSourceUrls: ['https://linear.app/blog/enterprise-release'],
      })
      .mockResolvedValueOnce({
        subject: 'Linear enterprise launch & release reliability',
        openingSentence: 'Saw the recent rollout of Linear enterprise workflows.',
        referencedDevelopment: 'Linear enterprise release',
        valueProposition: 'Automated release reliability telemetry for enterprise customers.',
        callToAction: 'Worth a 15-minute conversation next Tuesday?',
        body: 'Hi Karri,\n\nSaw the recent rollout of Linear enterprise workflows. As larger engineering orgs adopt stricter release gates, automated reliability reporting helps prevent regressions without slowing shipping.\n\nWorth a 15-minute conversation next Tuesday?\n\nBest,\n[Your Name]',
        supportingSourceUrls: ['https://linear.app/blog/enterprise-release'],
      });

    const emailService = new EmailGenerationService({ generateStructuredJson: generateMock });
    const draft = await emailService.generateEmailDraft({
      prospect: mockProspect,
      opportunity: {
        title: 'Enterprise release launch',
        supportingEvidence: 'Blog post on enterprise workflows.',
        businessImplication: 'Higher reliability demands.',
        whyItMattersToProspect: 'Directly tied to product scale.',
        supportingSourceUrls: ['https://linear.app/blog/enterprise-release'],
      },
    });

    expect(generateMock).toHaveBeenCalledTimes(2);
    expect(findBannedGenericPhrases(draft.body)).toHaveLength(0);
    expect(draft.body).not.toContain('I hope this email finds you well');
  });

  it('disambiguates competing company domains using industry/objective context', async () => {
    const searchSpy = vi.spyOn(searchProviderService, 'search').mockResolvedValue([
      {
        title: 'Bolt — European Mobility & Ride-Hailing Superapp',
        url: 'https://bolt.eu',
        snippet: 'Ride-hailing, scooters, and food delivery across Europe.',
        publishedDate: null,
        sourceDomain: 'bolt.eu',
        queryUsed: 'bolt',
      },
      {
        title: 'Bolt — One-Click Checkout & Fraud Telemetry for Merchants',
        url: 'https://bolt.com',
        snippet: 'Fintech checkout infrastructure and enterprise payments conversion platform.',
        publishedDate: null,
        sourceDomain: 'bolt.com',
        queryUsed: 'bolt',
      },
    ]);
    const metaSpy = vi.spyOn(searchProviderService, 'fetchWebsiteMetadata').mockResolvedValue({
      url: 'https://bolt.com',
      reachable: true,
      statusCode: 200,
      relevantLinks: [],
    });

    const researchSvc = new ResearchService();
    const ambiguousProspect = {
      _id: '507f1f77bcf86cd799439022',
      companyName: 'Bolt',
      normalizedCompanyName: 'bolt',
      targetIndustryOrObjective: 'Fintech checkout conversion & payments',
      productDescription: 'Merchant payments optimization',
    } as unknown as IProspect;

    const result = await researchSvc.identifyCompanyWebsite(ambiguousProspect, 'run-1');

    expect(result.websiteUrl).toBe('https://bolt.com');
    expect(result.ambiguousDomainsDetected).toBe(true);
    expect(result.candidateDomains.map((c) => c.domain)).toContain('bolt.eu');
    searchSpy.mockRestore();
    metaSpy.mockRestore();
  });

  it('quarantines homonym sources and halts when wrong entity dominates results', async () => {
    const fakeAi: ILlmClient = {
      generateStructuredJson: vi.fn().mockResolvedValue({
        companyOverview: {
          summary: 'Mixed search results for Bolt returned EV and ride-hailing coverage.',
          industry: 'Unavailable',
          headquartersOrMarkets: 'Unavailable',
          currentSituation: 'Unverified entity match.',
          informationConfidence: 'low',
        },
        prospectProfile: {
          name: 'Not specified',
          role: 'Not specified',
          roleFocus: 'Unavailable',
          publicSignalsFound: false,
          notes: 'No individual match.',
          tenureStatus: 'unverified',
        },
        entityAssessment: {
          status: 'wrong_entity_dominant',
          quarantinedSources: [
            {
              url: 'https://news.example.com/chevy-bolt-ev',
              title: 'Chevy Bolt EV updates',
              suspectedEntity: 'Chevrolet Bolt EV',
              reason: 'Automotive product, not Bolt fintech.',
            },
          ],
        },
        sensitivityFlags: [],
        classifiedDevelopments: [
          {
            // Even if the LLM erroneously included a quarantined URL in developments, backend strips it
            sourceUrl: 'https://news.example.com/chevy-bolt-ev',
            title: 'EV refresh',
            description: 'Automotive refresh unrelated to target company.',
            publicationDate: '2026-08-01',
            sourceType: 'news',
            relevanceToProspect: 'None',
            isRecent: true,
          },
        ],
        businessChallenges: [],
        conflictingInformation: [],
        dataSufficiency: {
          sufficientForPersonalisedOutreach: true,
          reason: 'Should be overridden by quarantine + wrong_entity_dominant.',
        },
      }),
    };

    const service = new ResearchAnalysisService(fakeAi);
    const analysis = await service.analyseResearch(mockProspect, {
      websiteUrl: undefined,
      rawResults: [
        {
          title: 'Chevy Bolt EV updates',
          url: 'https://news.example.com/chevy-bolt-ev',
          snippet: 'GM announces new Chevy Bolt EV updates.',
          publishedDate: '2026-08-01',
          sourceDomain: 'news.example.com',
          queryUsed: 'bolt',
        },
      ],
      queriesExecuted: ['bolt'],
      queryErrors: [],
      prospectSignalsCount: 0,
    });

    expect(analysis.entityAssessment.quarantinedSources).toHaveLength(1);
    expect(analysis.classifiedDevelopments).toHaveLength(0);
    expect(analysis.dataSufficiency.sufficientForPersonalisedOutreach).toBe(false);
    expect(analysis.dataSufficiency.reason).toMatch(/Entity ambiguity detected/i);
  });

  it('caps recency scores deterministically for undated and stale findings and flags role mismatch', async () => {
    const fakeAi: ILlmClient = {
      generateStructuredJson: vi.fn().mockResolvedValue({
        opportunities: [
          {
            title: 'Undated About Page Claim',
            supportingEvidence: 'Evergreen enterprise workflow capabilities.',
            businessImplication: 'Ongoing reliability expectations.',
            whyItMattersToProspect: 'General platform alignment.',
            confidenceLevel: 'high',
            supportingSourceUrls: ['https://linear.app/about'],
            scoreCriteria: {
              recency: 24, // LLM inflated recency on an undated page
              specificity: 18,
              roleAlignment: 6, // Role mismatch -> triggers internal_routing
              productFit: 18,
              rationale: 'Strategic product posture.',
            },
          },
          {
            title: 'Stale 2023 Press Release',
            supportingEvidence: '2023 integration announcement.',
            businessImplication: 'Legacy ecosystem expansion.',
            whyItMattersToProspect: 'Historical context.',
            confidenceLevel: 'medium',
            supportingSourceUrls: ['https://linear.app/blog/2023-release'],
            scoreCriteria: {
              recency: 21, // LLM inflated recency on a >12m old source
              specificity: 19,
              roleAlignment: 18,
              productFit: 18,
              rationale: 'Integration announcement.',
            },
          },
        ],
        selectionReasoning: 'Ranked after temporal guardrails.',
      }),
    };

    const oppService = new OpportunityIdentificationService(fakeAi);
    const result = await oppService.identifyAndRankOpportunities(
      mockProspect,
      {
        companyOverview: {
          summary: 'Summary',
          industry: 'SaaS',
          headquartersOrMarkets: 'Global',
          currentSituation: 'Operating',
          informationConfidence: 'medium',
        },
        prospectProfile: {
          name: 'Karri',
          role: 'VP of People',
          roleFocus: 'Org growth',
          publicSignalsFound: false,
          notes: 'Limited role signals',
          tenureStatus: 'active',
        },
        entityAssessment: { status: 'verified_single_entity', quarantinedSources: [] },
        sensitivityFlags: [],
        classifiedDevelopments: [],
        businessChallenges: [],
        conflictingInformation: [],
        dataSufficiency: { sufficientForPersonalisedOutreach: true, reason: 'Ok' },
      },
      [
        {
          title: 'About Linear',
          description: 'Platform overview',
          sourceUrl: 'https://linear.app/about',
          publicationDate: null,
          sourceType: 'official_website',
          relevanceToProspect: 'Background',
        },
        {
          title: '2023 Release',
          description: 'Old launch',
          sourceUrl: 'https://linear.app/blog/2023-release',
          publicationDate: '2023-05-10',
          sourceType: 'product_launch',
          relevanceToProspect: 'Historical',
        },
      ]
    );

    const undatedOpp = result.opportunities.find((o) => o.temporalBasis === 'undated');
    const staleOpp = result.opportunities.find((o) => o.temporalBasis === 'stale');

    expect(undatedOpp).toBeDefined();
    expect(undatedOpp!.scoreBreakdown.recency).toBe(8);
    expect(undatedOpp!.recencyCapped).toBe(true);
    expect(undatedOpp!.relevanceScore).toBe(8 + 18 + 6 + 18); // 50
    expect(undatedOpp!.outreachStrategy).toBe('internal_routing');

    expect(staleOpp).toBeDefined();
    expect(staleOpp!.scoreBreakdown.recency).toBe(6);
    expect(staleOpp!.recencyCapped).toBe(true);
    expect(staleOpp!.relevanceScore).toBe(6 + 19 + 18 + 18); // 61
  });

  it('catches and rewrites fabricated recency claims when evidence is undated or stale', async () => {
    const generateMock = vi
      .fn()
      .mockResolvedValueOnce({
        subject: 'Congrats on your recent platform expansion',
        openingSentence: 'Saw Linear recently launched enterprise governance.',
        referencedDevelopment: 'Enterprise workflow overview',
        valueProposition: 'Automated release reliability telemetry.',
        callToAction: 'Open to a brief chat next week?',
        body: 'Hi Karri,\n\nSaw you just launched enterprise workflows this month.\n\nBest,\n[Your Name]',
        supportingSourceUrls: ['https://linear.app/about'],
      })
      .mockResolvedValueOnce({
        subject: 'Routing question: release reliability at Linear',
        openingSentence: 'Looking at Linear’s enterprise workflow direction on your platform pages.',
        referencedDevelopment: 'Enterprise workflow capabilities',
        valueProposition: 'Automated release reliability telemetry.',
        callToAction: 'Could you point me to the engineering lead overseeing release governance?',
        body: 'Hi Karri,\n\nLooking at Linear’s enterprise workflow direction on your platform pages, release reliability becomes critical as large engineering orgs standardize deployment gates. Since this may sit outside your direct remit, could you point me to the right owner?\n\nBest,\n[Your Name]',
        supportingSourceUrls: ['https://linear.app/about'],
      });

    const emailService = new EmailGenerationService({ generateStructuredJson: generateMock });
    const draft = await emailService.generateEmailDraft({
      prospect: mockProspect,
      opportunity: {
        title: 'Enterprise governance capabilities',
        supportingEvidence: 'Platform overview mentions enterprise security workflows.',
        businessImplication: 'Higher reliability demands.',
        whyItMattersToProspect: 'Cross-functional visibility.',
        supportingSourceUrls: ['https://linear.app/about'],
        temporalBasis: 'undated',
        outreachStrategy: 'internal_routing',
      },
      sensitivityFlags: ['conflicting_facts', 'domain_redirect_acquired'],
      conflictingInformation: [
        {
          topic: 'Headcount trajectory',
          description: 'Conflicting reports across sources.',
          sourceUrls: ['https://linear.app/about'],
        },
      ],
      redirectedToDomain: 'parentcorp.com',
    });

    expect(generateMock).toHaveBeenCalledTimes(2);
    expect(findMisleadingRecencyPhrases(`${draft.subject} ${draft.body}`)).toHaveLength(0);
    expect(draft.temporalBasis).toBe('undated');
    expect(draft.outreachStrategy).toBe('internal_routing');
    expect(draft.safetyWarnings.length).toBeGreaterThanOrEqual(4);
  });
});
