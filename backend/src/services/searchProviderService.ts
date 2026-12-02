import axios, { AxiosError } from 'axios';
import { env, getIntegrationStatus } from '../config/env.js';
import { ConfigurationError, ExternalApiError, RateLimitError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { assertPublicHostname, extractDomain, isValidHttpUrl, normalizeSourceUrl } from '../utils/urlUtils.js';

export interface SearchResultItem {
  title: string;
  url: string;
  snippet: string;
  publishedDate: string | null;
  sourceDomain: string;
  queryUsed: string;
}

export interface SearchQueryOptions {
  query: string;
  maxResults?: number;
  topic?: 'general' | 'news';
  days?: number;
}

export interface WebsiteMetadata {
  url: string;
  reachable: boolean;
  statusCode?: number;
  title?: string;
  description?: string;
  redirectedToUrl?: string;
  redirectedToDomain?: string;
  relevantLinks: Array<{ label: string; url: string }>;
  error?: string;
}

export interface ISearchProvider {
  readonly providerName: string;
  search(options: SearchQueryOptions): Promise<SearchResultItem[]>;
}

async function withRetry<T>(
  fn: () => Promise<T>,
  retries = 2,
  context: { provider: string; query?: string }
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      attempt += 1;
      const isAxios = axios.isAxiosError(err);
      const status = isAxios ? (err as AxiosError).response?.status : undefined;

      if (status === 429) {
        if (attempt > retries) {
          throw new RateLimitError(
            `${context.provider} API rate limit exceeded. Please wait and try again.`,
            { status, query: context.query }
          );
        }
      } else if (status && status >= 400 && status < 500) {
        throw new ExternalApiError(
          `${context.provider} search request failed with status ${status}.`,
          status,
          { query: context.query }
        );
      } else if (attempt > retries) {
        const message = err instanceof Error ? err.message : 'Unknown search error';
        throw new ExternalApiError(
          `${context.provider} search request failed: ${message}`,
          502,
          { query: context.query }
        );
      }

      const backoffMs = 500 * Math.pow(2, attempt - 1);
      logger.warn('Retrying search provider request', {
        provider: context.provider,
        attempt,
        backoffMs,
      });
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
    }
  }
}

export class TavilySearchProvider implements ISearchProvider {
  readonly providerName = 'tavily';

  constructor(
    private readonly apiKey: string,
    private readonly timeoutMs: number
  ) {}

  async search(options: SearchQueryOptions): Promise<SearchResultItem[]> {
    if (!this.apiKey) {
      throw new ConfigurationError(
        'TAVILY_API_KEY is not configured. Add it to .env to enable live web research.'
      );
    }

    return withRetry(
      async () => {
        const response = await axios.post<{
          results?: Array<{
            title?: string;
            url?: string;
            content?: string;
            published_date?: string;
          }>;
        }>(
          'https://api.tavily.com/search',
          {
            api_key: this.apiKey,
            query: options.query,
            search_depth: 'advanced',
            topic: options.topic ?? 'general',
            max_results: options.maxResults ?? env.RESEARCH_MAX_RESULTS_PER_QUERY,
            ...(options.days ? { days: options.days } : {}),
            include_answer: false,
            include_raw_content: false,
          },
          { timeout: this.timeoutMs }
        );

        const rawResults = response.data.results ?? [];
        return rawResults
          .filter((item) => item.url && isValidHttpUrl(item.url) && item.title)
          .map((item) => {
            const cleanUrl = normalizeSourceUrl(item.url!);
            let domain = '';
            try {
              domain = new URL(cleanUrl).hostname.replace(/^www\./, '');
            } catch {
              domain = '';
            }
            return {
              title: item.title!.trim(),
              url: cleanUrl,
              snippet: (item.content ?? '').trim(),
              publishedDate: item.published_date?.trim() || null,
              sourceDomain: domain,
              queryUsed: options.query,
            };
          });
      },
      2,
      { provider: this.providerName, query: options.query }
    );
  }
}

export class SerperSearchProvider implements ISearchProvider {
  readonly providerName = 'serper';

  constructor(
    private readonly apiKey: string,
    private readonly timeoutMs: number
  ) {}

  async search(options: SearchQueryOptions): Promise<SearchResultItem[]> {
    if (!this.apiKey) {
      throw new ConfigurationError(
        'SERPER_API_KEY is not configured. Add it to .env to enable live web research.'
      );
    }

    const endpoint =
      options.topic === 'news'
        ? 'https://google.serper.dev/news'
        : 'https://google.serper.dev/search';

    return withRetry(
      async () => {
        const response = await axios.post<{
          organic?: Array<{
            title?: string;
            link?: string;
            snippet?: string;
            date?: string;
          }>;
          news?: Array<{
            title?: string;
            link?: string;
            snippet?: string;
            date?: string;
          }>;
        }>(
          endpoint,
          {
            q: options.query,
            num: options.maxResults ?? env.RESEARCH_MAX_RESULTS_PER_QUERY,
          },
          {
            headers: {
              'X-API-KEY': this.apiKey,
              'Content-Type': 'application/json',
            },
            timeout: this.timeoutMs,
          }
        );

        const items =
          options.topic === 'news'
            ? (response.data.news ?? response.data.organic ?? [])
            : (response.data.organic ?? []);

        return items
          .filter((item) => item.link && isValidHttpUrl(item.link) && item.title)
          .map((item) => {
            const cleanUrl = normalizeSourceUrl(item.link!);
            let domain = '';
            try {
              domain = new URL(cleanUrl).hostname.replace(/^www\./, '');
            } catch {
              domain = '';
            }
            return {
              title: item.title!.trim(),
              url: cleanUrl,
              snippet: (item.snippet ?? '').trim(),
              publishedDate: item.date?.trim() || null,
              sourceDomain: domain,
              queryUsed: options.query,
            };
          });
      },
      2,
      { provider: this.providerName, query: options.query }
    );
  }
}

export class SearchProviderService {
  getActiveProvider(): ISearchProvider {
    const status = getIntegrationStatus();
    if (!status.search.configured) {
      throw new ConfigurationError(
        status.search.missingReason ?? 'Web search provider is not configured.'
      );
    }

    if (env.SEARCH_PROVIDER === 'serper') {
      return new SerperSearchProvider(env.SERPER_API_KEY, env.EXTERNAL_REQUEST_TIMEOUT_MS);
    }
    return new TavilySearchProvider(env.TAVILY_API_KEY, env.EXTERNAL_REQUEST_TIMEOUT_MS);
  }

  async search(options: SearchQueryOptions): Promise<SearchResultItem[]> {
    const provider = this.getActiveProvider();
    return provider.search(options);
  }

  async fetchWebsiteMetadata(websiteUrl: string): Promise<WebsiteMetadata> {
    try {
      const parsed = new URL(websiteUrl);
      assertPublicHostname(parsed.hostname);

      const response = await axios.get<string>(websiteUrl, {
        timeout: Math.min(env.EXTERNAL_REQUEST_TIMEOUT_MS, 10000),
        maxContentLength: 2 * 1024 * 1024,
        maxBodyLength: 2 * 1024 * 1024,
        maxRedirects: 3,
        headers: {
          'User-Agent': 'SignalReachB2BBot/1.0 (+https://example.invalid)',
          Accept: 'text/html,application/xhtml+xml',
        },
        responseType: 'text',
        validateStatus: (status) => status >= 200 && status < 400,
      });

      const html = typeof response.data === 'string' ? response.data.slice(0, 512 * 1024) : '';
      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const descMatch =
        html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
        html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i) ||
        html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);

      const relevantLinks: Array<{ label: string; url: string }> = [];
      const linkRegex = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
      const seenLinks = new Set<string>();
      let match: RegExpExecArray | null;

      while ((match = linkRegex.exec(html)) !== null && relevantLinks.length < 6) {
        const href = match[1]?.trim();
        const label = match[2]?.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
        if (!href || !label || href.startsWith('#') || href.startsWith('mailto:')) continue;
        if (!/(news|press|blog|about|careers|jobs|announcements|product)/i.test(href + ' ' + label)) {
          continue;
        }
        try {
          const resolved = new URL(href, websiteUrl).toString();
          if (isValidHttpUrl(resolved) && !seenLinks.has(resolved)) {
            seenLinks.add(resolved);
            relevantLinks.push({ label: label.slice(0, 80), url: normalizeSourceUrl(resolved) });
          }
        } catch {
          // Ignore malformed relative hrefs
        }
      }

      const responseUrl = (
        response.request as { res?: { responseUrl?: string } } | undefined
      )?.res?.responseUrl;
      const originalDomain = extractDomain(websiteUrl);
      const resolvedDomain = responseUrl ? extractDomain(responseUrl) : undefined;
      const crossDomainRedirect =
        Boolean(responseUrl && resolvedDomain && originalDomain && resolvedDomain !== originalDomain);

      return {
        url: websiteUrl,
        reachable: true,
        statusCode: response.status,
        title: titleMatch?.[1]?.replace(/\s+/g, ' ').trim(),
        description: descMatch?.[1]?.replace(/\s+/g, ' ').trim(),
        ...(crossDomainRedirect
          ? {
              redirectedToUrl: normalizeSourceUrl(responseUrl!),
              redirectedToDomain: resolvedDomain,
            }
          : {}),
        relevantLinks,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach website';
      logger.warn('Company website metadata fetch failed', { websiteUrl, error: message });
      return {
        url: websiteUrl,
        reachable: false,
        relevantLinks: [],
        error: message,
      };
    }
  }
}

export const searchProviderService = new SearchProviderService();
