import type { IProspect } from '../models/index.js';
import { logger } from '../utils/logger.js';
import { extractDomain, normalizeSourceUrl } from '../utils/urlUtils.js';
import {
  searchProviderService,
  type SearchResultItem,
  type WebsiteMetadata,
} from './searchProviderService.js';

export interface CandidateDomain {
  domain: string;
  url: string;
  title: string;
  score: number;
}

export interface CollectedResearchBundle {
  websiteUrl?: string;
  websiteMetadata?: WebsiteMetadata;
  candidateDomains?: CandidateDomain[];
  ambiguousDomainsDetected?: boolean;
  rawResults: SearchResultItem[];
  queriesExecuted: string[];
  queryErrors: Array<{ query: string; error: string }>;
  prospectSignalsCount: number;
}

const AGGREGATOR_BLOCKLIST = [
  'zoominfo.com',
  'apollo.io',
  'rocketreach.co',
  'lusha.com',
  'dnb.com',
  'crunchbase.com',
];

const STOP_WORDS = new Set([
  'with',
  'from',
  'that',
  'this',
  'into',
  'your',
  'their',
  'about',
  'platform',
  'enterprise',
  'company',
  'business',
  'software',
  'solutions',
  'services',
  'team',
]);

function extractContextKeywords(prospect: IProspect): string[] {
  const combined = [
    prospect.targetIndustryOrObjective ?? '',
    prospect.productDescription ?? '',
    prospect.jobTitle ?? '',
  ]
    .join(' ')
    .toLowerCase();

  const words = combined.match(/[a-z]{4,}/g) ?? [];
  return Array.from(new Set(words.filter((w) => !STOP_WORDS.has(w)))).slice(0, 12);
}

function scoreUrlForOfficialWebsite(
  item: Pick<SearchResultItem, 'url' | 'title' | 'snippet'>,
  prospect: IProspect
): number {
  const domain = extractDomain(item.url) ?? '';
  if (!domain) return -10;
  if (
    AGGREGATOR_BLOCKLIST.some((blocked) => domain.includes(blocked)) ||
    domain.includes('linkedin.com') ||
    domain.includes('wikipedia.org') ||
    domain.includes('facebook.com') ||
    domain.includes('twitter.com') ||
    domain.includes('x.com')
  ) {
    return -5;
  }

  const compactCompany = prospect.companyName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const compactDomain = domain.split('.')[0]?.replace(/[^a-z0-9]/g, '') ?? '';
  let score = 0;
  if (compactDomain === compactCompany) score += 10;
  else if (compactDomain.includes(compactCompany) || compactCompany.includes(compactDomain)) score += 6;

  try {
    const parsed = new URL(item.url);
    if (parsed.pathname === '/' || parsed.pathname === '') score += 3;
  } catch {
    // ignore
  }

  // Context affinity disambiguation: boost domains whose text aligns with industry/objective
  const contextKeywords = extractContextKeywords(prospect);
  if (contextKeywords.length > 0) {
    const text = `${item.title} ${item.snippet}`.toLowerCase();
    let hits = 0;
    for (const kw of contextKeywords) {
      if (text.includes(kw)) hits += 1;
    }
    score += Math.min(8, hits * 2);
  }

  return score;
}

export class ResearchService {
  async identifyCompanyWebsite(
    prospect: IProspect,
    runId: string
  ): Promise<{
    websiteUrl?: string;
    websiteMetadata?: WebsiteMetadata;
    candidateDomains: CandidateDomain[];
    ambiguousDomainsDetected: boolean;
  }> {
    if (prospect.companyWebsite) {
      const metadata = await searchProviderService.fetchWebsiteMetadata(prospect.companyWebsite);
      return {
        websiteUrl: prospect.companyWebsite,
        websiteMetadata: metadata,
        candidateDomains: [],
        ambiguousDomainsDetected: false,
      };
    }

    const industryHint = prospect.targetIndustryOrObjective
      ? ` ${prospect.targetIndustryOrObjective.split(/[&,]/)[0].trim()}`
      : '';
    const query = `"${prospect.companyName}"${industryHint} official website`;
    logger.info('Searching for official company website', { researchRunId: runId, query });

    const results = await searchProviderService.search({ query, maxResults: 6 });
    if (results.length === 0) {
      return { websiteUrl: undefined, candidateDomains: [], ambiguousDomainsDetected: false };
    }

    // Deduplicate to best-scoring candidate per domain
    const byDomain = new Map<string, CandidateDomain>();
    for (const item of results) {
      const domain = extractDomain(item.url);
      if (!domain) continue;
      const score = scoreUrlForOfficialWebsite(item, prospect);
      if (score < 0) continue;
      let rootUrl = item.url;
      try {
        rootUrl = new URL(item.url).origin;
      } catch {
        // keep original
      }
      const existing = byDomain.get(domain);
      if (!existing || score > existing.score) {
        byDomain.set(domain, {
          domain,
          url: rootUrl,
          title: item.title,
          score,
        });
      }
    }

    const candidateDomains = Array.from(byDomain.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);

    const best = candidateDomains[0];
    if (!best) {
      return { websiteUrl: undefined, candidateDomains: [], ambiguousDomainsDetected: false };
    }

    const second = candidateDomains[1];
    const ambiguousDomainsDetected = Boolean(
      second && (best.score - second.score <= 6 || second.score >= 10)
    );

    const metadata = await searchProviderService.fetchWebsiteMetadata(best.url);
    return {
      websiteUrl: best.url,
      websiteMetadata: metadata,
      candidateDomains,
      ambiguousDomainsDetected,
    };
  }

  async retrievePublicInformation(
    prospect: IProspect,
    websiteUrl: string | undefined,
    websiteMetadata: WebsiteMetadata | undefined,
    runId: string,
    extras?: { candidateDomains?: CandidateDomain[]; ambiguousDomainsDetected?: boolean }
  ): Promise<CollectedResearchBundle> {
    const domain = extractDomain(websiteUrl);
    const queries: Array<{
      query: string;
      topic: 'general' | 'news';
      days?: number;
      category: string;
    }> = [
      {
        query: `"${prospect.companyName}" news announcement OR launch OR partnership 2025 2026`,
        topic: 'news',
        days: 365,
        category: 'recent_news',
      },
      {
        query: `"${prospect.companyName}" funding OR acquisition OR expansion OR leadership`,
        topic: 'news',
        days: 365,
        category: 'strategic_developments',
      },
      {
        query: `"${prospect.companyName}" hiring OR careers OR job openings`,
        topic: 'general',
        category: 'hiring_trends',
      },
    ];

    if (domain) {
      queries.push({
        query: `site:${domain} press OR blog OR news OR release`,
        topic: 'general',
        category: 'official_site',
      });
    } else {
      queries.push({
        query: `"${prospect.companyName}" product overview customers`,
        topic: 'general',
        category: 'company_overview',
      });
    }

    if (prospect.fullName) {
      const rolePart = prospect.jobTitle ? ` "${prospect.jobTitle}"` : '';
      queries.push({
        query: `"${prospect.fullName}" "${prospect.companyName}"${rolePart} interview OR post OR announcement`,
        topic: 'general',
        category: 'prospect_role',
      });
    }

    const allResults: SearchResultItem[] = [];
    const seenUrls = new Set<string>();
    const queriesExecuted: string[] = [];
    const queryErrors: Array<{ query: string; error: string }> = [];
    let prospectSignalsCount = 0;

    if (websiteMetadata?.reachable && websiteMetadata.description) {
      const normalizedHome = normalizeSourceUrl(websiteMetadata.url);
      seenUrls.add(normalizedHome);
      allResults.push({
        title: websiteMetadata.title || `${prospect.companyName} Official Website`,
        url: normalizedHome,
        snippet: websiteMetadata.description,
        publishedDate: null,
        sourceDomain: extractDomain(normalizedHome) ?? '',
        queryUsed: 'direct_website_fetch',
      });
    }

    const settled = await Promise.allSettled(
      queries.map(async (q) => {
        queriesExecuted.push(q.query);
        const items = await searchProviderService.search({
          query: q.query,
          topic: q.topic,
          days: q.days,
        });
        return { category: q.category, items };
      })
    );

    for (let i = 0; i < settled.length; i++) {
      const result = settled[i];
      const q = queries[i];
      if (result.status === 'fulfilled') {
        for (const item of result.value.items) {
          const normalized = normalizeSourceUrl(item.url);
          if (seenUrls.has(normalized)) continue;
          seenUrls.add(normalized);
          allResults.push(item);
          if (result.value.category === 'prospect_role') {
            prospectSignalsCount += 1;
          }
        }
      } else {
        const message =
          result.reason instanceof Error ? result.reason.message : 'Query execution failed';
        logger.warn('Research query failed', {
          researchRunId: runId,
          query: q.query,
          error: message,
        });
        queryErrors.push({ query: q.query, error: message });
      }
    }

    return {
      websiteUrl,
      websiteMetadata,
      candidateDomains: extras?.candidateDomains,
      ambiguousDomainsDetected: extras?.ambiguousDomainsDetected,
      rawResults: allResults,
      queriesExecuted,
      queryErrors,
      prospectSignalsCount,
    };
  }
}

export const researchService = new ResearchService();
