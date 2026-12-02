import net from 'net';
import { ValidationError } from './errors.js';

const PRIVATE_HOSTNAMES = new Set(['localhost', 'localhost.localdomain', 'ip6-localhost']);

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  return (
    normalized === '::1' ||
    normalized === '::' ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    normalized.startsWith('fe80:')
  );
}

export function assertPublicHostname(hostname: string): void {
  const lower = hostname.toLowerCase();
  if (PRIVATE_HOSTNAMES.has(lower) || lower.endsWith('.local') || lower.endsWith('.internal')) {
    throw new ValidationError(`Private or internal hostname is not allowed: ${hostname}`);
  }
  const ipVersion = net.isIP(lower);
  if (ipVersion === 4 && isPrivateIpv4(lower)) {
    throw new ValidationError(`Private IPv4 address is not allowed: ${hostname}`);
  }
  if (ipVersion === 6 && isPrivateIpv6(lower)) {
    throw new ValidationError(`Private IPv6 address is not allowed: ${hostname}`);
  }
}

export function normalizeWebsiteUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new ValidationError(`Invalid company website URL: "${raw}"`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ValidationError('Company website must use http or https protocol.');
  }

  if (!parsed.hostname || !parsed.hostname.includes('.')) {
    throw new ValidationError(`Company website hostname appears invalid: "${parsed.hostname}"`);
  }

  assertPublicHostname(parsed.hostname);

  parsed.hash = '';
  const cleanPath = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
  return `${parsed.protocol}//${parsed.hostname.toLowerCase()}${cleanPath}`;
}

export function extractDomain(urlString?: string | null): string | undefined {
  if (!urlString) return undefined;
  try {
    const parsed = new URL(urlString);
    return parsed.hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return undefined;
  }
}

export function normalizeCompanyName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\b(inc|incorporated|llc|ltd|limited|corp|corporation|co|gmbh|plc|pvt)\b\.?/gi, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeSourceUrl(raw: string): string {
  try {
    const parsed = new URL(raw.trim());
    parsed.hash = '';
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return raw.trim();
  }
}
