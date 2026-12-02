import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import {
  EmailDraftModel,
  OutreachOpportunityModel,
  ProspectModel,
  ResearchFindingModel,
  ResearchRunModel,
} from '../models/index.js';
import { env } from '../config/env.js';
import { llmClient } from '../services/llmClient.js';
import { searchProviderService } from '../services/searchProviderService.js';

let mongod: MongoMemoryServer | null = null;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create({
    instance: { launchTimeout: 20000 },
  });
  await mongoose.connect(mongod.getUri());
}, 60000);

afterAll(async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongod) {
    await mongod.stop();
  }
});

beforeEach(async () => {
  await Promise.all([
    ProspectModel.deleteMany({}),
    ResearchRunModel.deleteMany({}),
    ResearchFindingModel.deleteMany({}),
    OutreachOpportunityModel.deleteMany({}),
    EmailDraftModel.deleteMany({}),
  ]);
  vi.restoreAllMocks();
});

async function waitForTerminalRun(app: ReturnType<typeof createApp>, runId: string) {
  for (let i = 0; i < 40; i++) {
    const res = await request(app).get(`/api/research/${runId}/status`);
    if (
      ['completed', 'partial', 'insufficient_data', 'failed'].includes(res.body.status)
    ) {
      return res.body;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('Timed out waiting for research run to reach terminal state');
}

describe('End-to-end API & workflow orchestration (MongoDB)', () => {
  it('returns transparent health status when DB is connected', async () => {
    const app = createApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.integrations.database.connected).toBe(true);
  });

  it('runs complete 7-stage workflow, prevents duplicate runs, and allows draft edit/approval', async () => {
    const app = createApp();

    // Configure runtime keys in memory for test run
    env.TAVILY_API_KEY = 'test-tavily-key';
    env.OPENAI_API_KEY = 'test-openai-key';

    vi.spyOn(searchProviderService, 'fetchWebsiteMetadata').mockResolvedValue({
      url: 'https://linear.app',
      reachable: true,
      statusCode: 200,
      title: 'Linear – Plan and build products',
      description: 'Purpose-built tool for modern product development.',
      relevantLinks: [],
    });

    vi.spyOn(searchProviderService, 'search').mockResolvedValue([
      {
        title: 'Linear launches enterprise release workflows',
        url: 'https://linear.app/blog/enterprise-workflows',
        snippet: 'Linear introduced new enterprise security and release governance workflows.',
        publishedDate: '2026-02-12',
        sourceDomain: 'linear.app',
        queryUsed: 'news',
      },
    ]);

    vi.spyOn(llmClient, 'generateStructuredJson')
      .mockResolvedValueOnce({
        companyOverview: {
          summary: 'Linear provides product planning and issue tracking for software teams.',
          industry: 'Software & DevTools',
          headquartersOrMarkets: 'Global',
          currentSituation: 'Expanding enterprise governance features.',
          informationConfidence: 'high',
        },
        prospectProfile: {
          name: 'Karri Saarinen',
          role: 'CEO',
          roleFocus: 'Product quality and enterprise scaling',
          publicSignalsFound: true,
          notes: 'Official blog launch cited.',
        },
        classifiedDevelopments: [
          {
            sourceUrl: 'https://linear.app/blog/enterprise-workflows',
            title: 'Enterprise release workflows launched',
            description: 'New enterprise security and release governance capabilities.',
            publicationDate: '2026-02-12',
            sourceType: 'product_launch',
            relevanceToProspect: 'Core strategic launch led by CEO.',
            isRecent: true,
          },
        ],
        businessChallenges: ['Enterprise release reliability at scale'],
        conflictingInformation: [],
        dataSufficiency: {
          sufficientForPersonalisedOutreach: true,
          reason: 'Recent official product launch verified.',
        },
      })
      .mockResolvedValueOnce({
        opportunities: [
          {
            title: 'Enterprise release governance rollout',
            supportingEvidence: 'Linear launched enterprise security and release workflows.',
            businessImplication: 'Enterprise accounts require stricter release telemetry.',
            whyItMattersToProspect: 'Supports upmarket enterprise adoption.',
            confidenceLevel: 'high',
            supportingSourceUrls: ['https://linear.app/blog/enterprise-workflows'],
            scoreCriteria: {
              recency: 24,
              specificity: 23,
              roleAlignment: 22,
              productFit: 22,
              rationale: 'Recent official product launch directly aligned with executive goals.',
            },
          },
        ],
        selectionReasoning: 'Strongest recent launch.',
      })
      .mockResolvedValueOnce({
        subject: 'Linear enterprise workflows & release telemetry',
        openingSentence: 'Saw Linear recently rolled out enterprise release governance workflows.',
        referencedDevelopment: 'Enterprise release workflows launch',
        valueProposition: 'Automated reliability reporting across enterprise release gates.',
        callToAction: 'Open to a brief 15-minute chat next week?',
        body: 'Hi Karri,\n\nSaw Linear recently rolled out enterprise release governance workflows. As larger engineering orgs standardize release gates, automated telemetry keeps teams shipping fast without regressions.\n\nOpen to a brief 15-minute chat next week?\n\nBest,\n[Your Name]',
        supportingSourceUrls: ['https://linear.app/blog/enterprise-workflows'],
      });

    const startRes = await request(app).post('/api/research/start').send({
      fullName: 'Karri Saarinen',
      companyName: 'Linear',
      companyWebsite: 'https://linear.app',
      jobTitle: 'CEO',
      productDescription: 'Release telemetry platform',
    });

    expect(startRes.status).toBe(202);
    const runId = startRes.body.researchRunId;

    const finalStatus = await waitForTerminalRun(app, runId);
    expect(finalStatus.status).toBe('completed');
    expect(finalStatus.stages.every((s: { status: string }) => s.status === 'completed')).toBe(
      true
    );

    // Duplicate detection returns 409
    const dupRes = await request(app).post('/api/research/start').send({
      fullName: 'Karri Saarinen',
      companyName: 'Linear',
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('DUPLICATE_RESEARCH_RUN');

    // Results & Draft persistence
    const resultsRes = await request(app).get(`/api/research/${runId}/results`);
    expect(resultsRes.status).toBe(200);
    expect(resultsRes.body.findings).toHaveLength(1);
    expect(resultsRes.body.opportunities).toHaveLength(1);
    expect(resultsRes.body.opportunities[0].relevanceScore).toBe(91);
    expect(resultsRes.body.latestDraft.requiresHumanReview).toBe(true);
    expect(resultsRes.body.latestDraft.humanApproved).toBe(false);

    // Edit & approve draft
    const draftId = resultsRes.body.latestDraft._id;
    const updateRes = await request(app).put(`/api/drafts/${draftId}`).send({
      subject: 'Updated Subject Line',
      humanApproved: true,
    });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.draft.subject).toBe('Updated Subject Line');
    expect(updateRes.body.draft.humanApproved).toBe(true);
    expect(updateRes.body.draft.status).toBe('approved');

    // History reflects run
    const historyRes = await request(app).get('/api/history');
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.items).toHaveLength(1);
    expect(historyRes.body.items[0].companyName).toBe('Linear');

    // Delete draft
    const delRes = await request(app).delete(`/api/drafts/${draftId}`);
    expect(delRes.status).toBe(204);
  });

  it('handles research success + email generation failure (partial run) and retry', async () => {
    const app = createApp();
    env.TAVILY_API_KEY = 'test-tavily-key';
    env.OPENAI_API_KEY = 'test-openai-key';

    vi.spyOn(searchProviderService, 'fetchWebsiteMetadata').mockResolvedValue({
      url: 'https://acme.example.com',
      reachable: false,
      relevantLinks: [],
      error: 'Timeout',
    });

    vi.spyOn(searchProviderService, 'search').mockResolvedValue([
      {
        title: 'Acme expands to Europe',
        url: 'https://news.example.com/acme-eu',
        snippet: 'Acme opened a London office in 2026.',
        publishedDate: null,
        sourceDomain: 'news.example.com',
        queryUsed: 'news',
      },
    ]);

    vi.spyOn(llmClient, 'generateStructuredJson')
      .mockResolvedValueOnce({
        companyOverview: {
          summary: 'Acme builds logistics software.',
          industry: 'Logistics',
          headquartersOrMarkets: 'US & UK',
          currentSituation: 'Expanding into Europe.',
          informationConfidence: 'medium',
        },
        prospectProfile: {
          name: 'Not specified',
          role: 'Not specified',
          roleFocus: 'International growth',
          publicSignalsFound: false,
          notes: 'Company-level research only.',
        },
        classifiedDevelopments: [
          {
            sourceUrl: 'https://news.example.com/acme-eu',
            title: 'London office expansion',
            description: 'Opened a London office.',
            publicationDate: null,
            sourceType: 'news',
            relevanceToProspect: 'Signals European expansion.',
            isRecent: true,
          },
        ],
        businessChallenges: ['Cross-border compliance'],
        conflictingInformation: [],
        dataSufficiency: {
          sufficientForPersonalisedOutreach: true,
          reason: 'Clear expansion signal.',
        },
      })
      .mockResolvedValueOnce({
        opportunities: [
          {
            title: 'European market expansion',
            supportingEvidence: 'Opened London office.',
            businessImplication: 'New regional compliance needs.',
            whyItMattersToProspect: 'Scaling regional operations.',
            confidenceLevel: 'medium',
            supportingSourceUrls: ['https://news.example.com/acme-eu'],
            scoreCriteria: {
              recency: 18,
              specificity: 20,
              roleAlignment: 15,
              productFit: 18,
              rationale: 'Clear expansion event.',
            },
          },
        ],
        selectionReasoning: 'Top expansion opportunity.',
      })
      .mockRejectedValueOnce(new Error('Simulated LLM email timeout'))
      .mockResolvedValueOnce({
        subject: 'Supporting Acme UK expansion',
        openingSentence: 'Saw Acme recently opened its London office.',
        referencedDevelopment: 'London office opening',
        valueProposition: 'Faster regional onboarding.',
        callToAction: 'Worth connecting briefly next week?',
        body: 'Hi team,\n\nSaw Acme recently opened its London office. Scaling operations across regions often introduces new reporting friction.\n\nWorth connecting briefly next week?\n\nBest,\n[Your Name]',
        supportingSourceUrls: ['https://news.example.com/acme-eu'],
      });

    const startRes = await request(app).post('/api/research/start').send({
      companyName: 'Acme Logistics',
      forceRefresh: true,
    });
    const runId = startRes.body.researchRunId;
    const statusBody = await waitForTerminalRun(app, runId);

    expect(statusBody.status).toBe('partial');

    const resultsRes = await request(app).get(`/api/research/${runId}/results`);
    expect(resultsRes.body.latestDraft.status).toBe('generation_failed');
    expect(resultsRes.body.opportunities).toHaveLength(1);

    // Retry email generation succeeds
    const retryRes = await request(app)
      .post(`/api/research/${runId}/generate-email`)
      .send({ guidance: 'Keep it concise' });
    expect(retryRes.status).toBe(201);
    expect(retryRes.body.draft.status).toBe('draft');
    expect(retryRes.body.draft.version).toBe(2);
  });

  it('halts with insufficient_data and skips email generation when no public results exist', async () => {
    const app = createApp();
    env.TAVILY_API_KEY = 'test-tavily-key';
    env.OPENAI_API_KEY = 'test-openai-key';

    vi.spyOn(searchProviderService, 'search').mockResolvedValue([]);

    const startRes = await request(app).post('/api/research/start').send({
      companyName: 'Obscure Stealth Co',
      forceRefresh: true,
    });
    expect(startRes.status).toBe(202);
    const runId = startRes.body.researchRunId;

    const statusBody = await waitForTerminalRun(app, runId);
    expect(statusBody.status).toBe('insufficient_data');

    const resultsRes = await request(app).get(`/api/research/${runId}/results`);
    expect(resultsRes.body.findings).toHaveLength(0);
    expect(resultsRes.body.opportunities).toHaveLength(0);
    expect(resultsRes.body.latestDraft).toBeNull();
  });

  it('streams SSE status snapshot for a research run', async () => {
    const app = createApp();
    env.TAVILY_API_KEY = 'test-tavily-key';
    env.OPENAI_API_KEY = 'test-openai-key';
    vi.spyOn(searchProviderService, 'search').mockResolvedValue([]);

    const startRes = await request(app).post('/api/research/start').send({
      companyName: 'Stream Test Corp',
      forceRefresh: true,
    });
    const runId = startRes.body.researchRunId;
    await waitForTerminalRun(app, runId);

    const sseRes = await request(app)
      .get(`/api/research/${runId}/status?stream=true`)
      .set('Accept', 'text/event-stream');

    expect(sseRes.status).toBe(200);
    expect(sseRes.headers['content-type']).toContain('text/event-stream');
    expect(sseRes.text).toContain('data:');
    expect(sseRes.text).toContain('"type":"snapshot"');
  });

  it('halts automatic individual drafting when prospect departed and supports account-level leadership pivot', async () => {
    const app = createApp();
    env.TAVILY_API_KEY = 'test-tavily-key';
    env.OPENAI_API_KEY = 'test-openai-key';

    vi.spyOn(searchProviderService, 'fetchWebsiteMetadata').mockResolvedValue({
      url: 'https://acme.example.com',
      reachable: true,
      statusCode: 200,
      redirectedToDomain: 'parentcorp.com',
      redirectedToUrl: 'https://parentcorp.com/acme',
      relevantLinks: [],
    });

    vi.spyOn(searchProviderService, 'search').mockResolvedValue([
      {
        title: 'Acme expands API security suite; Jane Doe joins NewCo',
        url: 'https://news.example.com/acme-api-jane',
        snippet: 'Acme launched API telemetry. Former VP Jane Doe left Acme in January 2026.',
        publishedDate: '2026-08-15',
        sourceDomain: 'news.example.com',
        queryUsed: 'news',
      },
    ]);

    vi.spyOn(llmClient, 'generateStructuredJson')
      .mockResolvedValueOnce({
        companyOverview: {
          summary: 'Acme builds enterprise security software.',
          industry: 'Cybersecurity',
          headquartersOrMarkets: 'North America',
          currentSituation: 'Operating under ParentCorp following acquisition.',
          informationConfidence: 'high',
        },
        prospectProfile: {
          name: 'Jane Doe',
          role: 'VP of Engineering',
          roleFocus: 'Engineering delivery',
          publicSignalsFound: true,
          notes: 'Press coverage notes Jane Doe departed Acme in Jan 2026.',
          tenureStatus: 'departed_or_former',
          tenureEvidence: 'Former VP Jane Doe left Acme in January 2026',
        },
        entityAssessment: { status: 'verified_single_entity', quarantinedSources: [] },
        sensitivityFlags: ['acquisition_or_merger'],
        classifiedDevelopments: [
          {
            sourceUrl: 'https://news.example.com/acme-api-jane',
            title: 'API telemetry launch',
            description: 'Acme rolled out automated API security telemetry.',
            publicationDate: '2026-08-15',
            sourceType: 'product_launch',
            relevanceToProspect: 'Core engineering security initiative.',
            isRecent: true,
          },
        ],
        businessChallenges: ['Post-acquisition API governance'],
        conflictingInformation: [],
        dataSufficiency: {
          sufficientForPersonalisedOutreach: true,
          reason: 'Verified product launch.',
        },
      })
      .mockResolvedValueOnce({
        opportunities: [
          {
            title: 'Post-acquisition API telemetry integration',
            supportingEvidence: 'Launched API telemetry suite.',
            businessImplication: 'Cross-team governance needed across parent org.',
            whyItMattersToProspect: 'Engineering leadership owns rollout.',
            confidenceLevel: 'high',
            supportingSourceUrls: ['https://news.example.com/acme-api-jane'],
            scoreCriteria: {
              recency: 22,
              specificity: 21,
              roleAlignment: 19,
              productFit: 20,
              rationale: 'High specificity launch.',
            },
          },
        ],
        selectionReasoning: 'Top launch signal.',
      })
      .mockResolvedValueOnce({
        subject: 'API telemetry alignment for Acme engineering leadership',
        openingSentence: 'Saw Acme’s recent API telemetry rollout following the ParentCorp transition.',
        referencedDevelopment: 'API telemetry suite launch',
        valueProposition: 'Unified reliability visibility across integrated engineering teams.',
        callToAction: 'Who on the engineering leadership team owns release telemetry?',
        body: 'Hi Acme leadership team,\n\nSaw Acme’s rollout of automated API telemetry alongside the ParentCorp integration. Unified release reliability reporting helps integrated orgs avoid blind spots.\n\nWho on the engineering leadership team owns this initiative?\n\nBest,\n[Your Name]',
        supportingSourceUrls: ['https://news.example.com/acme-api-jane'],
      });

    const startRes = await request(app).post('/api/research/start').send({
      fullName: 'Jane Doe',
      companyName: 'Acme Security',
      companyWebsite: 'https://acme.example.com',
      jobTitle: 'VP of Engineering',
      forceRefresh: true,
    });
    const runId = startRes.body.researchRunId;

    const finalStatus = await waitForTerminalRun(app, runId);
    expect(finalStatus.status).toBe('partial');
    expect(finalStatus.outreachGuardrail?.blocked).toBe(true);
    expect(finalStatus.outreachGuardrail?.reasonCode).toBe('prospect_departed');

    const resultsBeforePivot = await request(app).get(`/api/research/${runId}/results`);
    expect(resultsBeforePivot.body.latestDraft).toBeNull();
    expect(resultsBeforePivot.body.run.sensitivityFlags).toContain('domain_redirect_acquired');

    // Pivot to account-level leadership outreach
    const pivotRes = await request(app)
      .post(`/api/research/${runId}/generate-email`)
      .send({ pivotToAccountOutreach: true });
    expect(pivotRes.status).toBe(201);
    expect(pivotRes.body.draft.accountLevelPivot).toBe(true);
    expect(pivotRes.body.draft.outreachStrategy).toBe('account_level_pivot');
    expect(pivotRes.body.draft.safetyWarnings.length).toBeGreaterThan(0);

    const resultsAfterPivot = await request(app).get(`/api/research/${runId}/results`);
    expect(resultsAfterPivot.body.run.status).toBe('completed');
    expect(resultsAfterPivot.body.run.outreachGuardrail).toBeUndefined();
  });

  it('blocks outreach with entity_ambiguity when all retrieved sources belong to unrelated namesakes', async () => {
    const app = createApp();
    env.TAVILY_API_KEY = 'test-tavily-key';
    env.OPENAI_API_KEY = 'test-openai-key';

    vi.spyOn(searchProviderService, 'search').mockResolvedValue([
      {
        title: 'Prism Optics Telescope Review',
        url: 'https://optics.example.com/prism',
        snippet: 'Optics review of the Prism binocular line.',
        publishedDate: '2026-07-01',
        sourceDomain: 'optics.example.com',
        queryUsed: 'prism',
      },
    ]);

    vi.spyOn(llmClient, 'generateStructuredJson').mockResolvedValueOnce({
      companyOverview: {
        summary: 'Search results returned unrelated consumer optics products.',
        industry: 'Unavailable',
        headquartersOrMarkets: 'Unavailable',
        currentSituation: 'Unverified target entity.',
        informationConfidence: 'low',
      },
      prospectProfile: {
        name: 'Not specified',
        role: 'Not specified',
        roleFocus: 'Unavailable',
        publicSignalsFound: false,
        notes: 'No target company signals.',
        tenureStatus: 'unverified',
      },
      entityAssessment: {
        status: 'wrong_entity_dominant',
        quarantinedSources: [
          {
            url: 'https://optics.example.com/prism',
            title: 'Prism Optics Telescope Review',
            suspectedEntity: 'Prism Consumer Optics',
            reason: 'Not the B2B SaaS target.',
          },
        ],
      },
      sensitivityFlags: [],
      classifiedDevelopments: [],
      businessChallenges: [],
      conflictingInformation: [],
      dataSufficiency: {
        sufficientForPersonalisedOutreach: false,
        reason: 'Wrong namesake entity dominated search results.',
      },
    });

    const startRes = await request(app).post('/api/research/start').send({
      companyName: 'Prism',
      targetIndustryOrObjective: 'B2B analytics SaaS',
      forceRefresh: true,
    });
    const runId = startRes.body.researchRunId;
    const statusBody = await waitForTerminalRun(app, runId);

    expect(statusBody.status).toBe('insufficient_data');
    expect(statusBody.outreachGuardrail?.reasonCode).toBe('entity_ambiguity');

    const resultsRes = await request(app).get(`/api/research/${runId}/results`);
    expect(resultsRes.body.findings).toHaveLength(0);
    expect(resultsRes.body.run.entityDisambiguation?.quarantinedSources).toHaveLength(1);
    expect(resultsRes.body.latestDraft).toBeNull();
  });
});
