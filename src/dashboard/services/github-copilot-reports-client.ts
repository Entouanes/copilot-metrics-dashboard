import { ReportEnvelope } from "@/features/common/models";

/**
 * Client-side (Next.js server action) helper for the Gen-3 Copilot Metrics report-download
 * API. Mirrors the two-step flow implemented in the .NET ingestion pipeline
 * (`GitHubCopilotReportsClient`): first call the REST endpoint to get an envelope of signed
 * download links, then immediately download and parse each link's NDJSON body. Used only by
 * the no-Cosmos-configured fallback path in `copilot-metrics-service.ts` - when Cosmos DB is
 * configured (the primary, documented architecture), data is read from the
 * `user_metrics_history` container instead, which the ingestion Azure Function keeps
 * up-to-date on its own schedule.
 */

const REPORT_BASE = "https://api.github.com";

export type ReportScope = "enterprise" | "organization";

const scopeBasePath = (scope: ReportScope, entity: string): string =>
  scope === "enterprise"
    ? `${REPORT_BASE}/enterprises/${entity}/copilot/metrics/reports`
    : `${REPORT_BASE}/orgs/${entity}/copilot/metrics/reports`;

const fetchEnvelope = async (
  url: string,
  token: string,
  version: string
): Promise<ReportEnvelope> => {
  const response = await fetch(url, {
    cache: "no-store",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": version,
    },
  });

  if (response.status === 204) {
    return { download_links: [] };
  }

  if (!response.ok) {
    // Diagnostic only: a 404 here is surprising if the same org/token/endpoint works via
    // curl, so surface exactly what this server process actually sent (never log the token
    // itself) to make config drift between this process and a manual curl test visible.
    if (response.status === 404) {
      console.error(
        `Gen-3 Copilot Metrics report 404 - request diagnostics: url=${url} tokenLength=${token.length} apiVersion=${JSON.stringify(version)}`
      );
    }
    throw new Error(
      `Gen-3 Copilot Metrics report request failed: HTTP ${response.status} ${response.statusText} (${url})`
    );
  }

  return (await response.json()) as ReportEnvelope;
};

/**
 * Downloads a single signed report link and parses its body as NDJSON (one JSON object per
 * line, not a JSON array). The link is unauthenticated and expires quickly, so this must be
 * called immediately after the envelope is fetched.
 */
const downloadNdjson = async <T>(downloadLink: string): Promise<T[]> => {
  const response = await fetch(downloadLink, { cache: "no-store" });

  if (response.status === 204) {
    return [];
  }

  if (!response.ok) {
    throw new Error(
      `Failed to download Gen-3 Copilot Metrics report content: HTTP ${response.status} ${response.statusText}`
    );
  }

  const text = await response.text();
  const results: T[] = [];

  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }
    try {
      results.push(JSON.parse(trimmed) as T);
    } catch {
      // Skip unparsable lines rather than failing the whole report, mirroring the backend's
      // NdjsonReader behavior.
      console.warn("Skipping unparsable NDJSON line in Gen-3 report response");
    }
  }

  return results;
};

const fetchAndParse = async <T>(
  url: string,
  token: string,
  version: string
): Promise<T[]> => {
  const envelope = await fetchEnvelope(url, token, version);
  const perLink = await Promise.all(
    envelope.download_links.map((link) => downloadNdjson<T>(link))
  );
  return perLink.flat();
};

/** Fetches the rolling trailing-28-day per-user activity report for the given scope/entity. */
export const getUsersRolling28Day = async <T>(
  scope: ReportScope,
  entity: string,
  token: string,
  version: string
): Promise<T[]> => {
  const reportName =
    scope === "enterprise" ? "users-28-day/latest" : "users-28-day/latest";
  const url = `${scopeBasePath(scope, entity)}/${reportName}`;
  return fetchAndParse<T>(url, token, version);
};

/** Fetches the single-day per-user activity report for the given scope/entity/day. */
export const getUsersDaily = async <T>(
  scope: ReportScope,
  entity: string,
  day: string,
  token: string,
  version: string
): Promise<T[]> => {
  const url = `${scopeBasePath(scope, entity)}/users-1-day?day=${day}`;
  return fetchAndParse<T>(url, token, version);
};

/** Fetches the single-day user->team membership report for the given scope/entity/day. */
export const getUserTeamsDaily = async <T>(
  scope: ReportScope,
  entity: string,
  day: string,
  token: string,
  version: string
): Promise<T[]> => {
  const url = `${scopeBasePath(scope, entity)}/user-teams-1-day?day=${day}`;
  return fetchAndParse<T>(url, token, version);
};

export const formatDay = (date: Date): string => date.toISOString().slice(0, 10);

/** Returns each calendar day (inclusive) between start and end, both formatted YYYY-MM-DD. */
export const enumerateDays = (start: Date, end: Date): string[] => {
  const days: string[] = [];
  const cursor = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())
  );
  const last = new Date(
    Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate())
  );
  while (cursor <= last) {
    days.push(formatDay(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
};
