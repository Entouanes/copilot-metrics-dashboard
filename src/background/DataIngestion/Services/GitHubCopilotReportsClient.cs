using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.CopilotDashboard.DataIngestion.Models;
using Microsoft.Extensions.Logging;

namespace Microsoft.CopilotDashboard.DataIngestion.Services
{
    /// <summary>
    /// Client for the Gen-3 GitHub Copilot metrics "report download" API
    /// (`/enterprises|orgs/{scope}/copilot/metrics/reports/...`), which replaces the Gen-2
    /// `/copilot/metrics` endpoints GitHub sunsets on April 2, 2026.
    ///
    /// Every report endpoint is a two-step fetch:
    ///   1. GET the report endpoint -> a small JSON envelope containing signed, short-lived
    ///      `download_links`.
    ///   2. GET each download link (NOT authenticated with the GitHub token - these are
    ///      pre-signed URLs) immediately, and parse the body as NDJSON (one JSON object per
    ///      line, not a JSON array).
    ///
    /// Endpoint path segments were confirmed from the Gen-3 API specification supplied for this
    /// migration: the aggregated report name is scope-prefixed (`enterprise-1-day` /
    /// `organization-1-day`, `enterprise-28-day` / `organization-28-day`), while the
    /// `users-1-day`, `users-28-day`, and `user-teams-1-day` report names are IDENTICAL for both
    /// scopes - only the base path (`/enterprises/{enterprise}/...` vs `/orgs/{organization}/...`)
    /// differs. This should be smoke-tested against a real token/tenant before production
    /// rollout, since GitHub had not finalized public docs for this API version at the time this
    /// was written.
    ///
    /// `repos-1-day` (per-repository PR/coding-agent activity) is intentionally NOT implemented
    /// here - the dashboard does not surface repo-level metrics today, so this is deferred as a
    /// documented follow-up rather than in scope for this migration.
    /// </summary>
    public class GitHubCopilotReportsClient
    {
        private const string ReportDownloadHttpClientName = "GitHubCopilotReportDownload";

        private readonly HttpClient _httpClient;
        private readonly IHttpClientFactory _httpClientFactory;
        private readonly ILogger _logger;

        public GitHubCopilotReportsClient(
            HttpClient httpClient,
            IHttpClientFactory httpClientFactory,
            ILogger<GitHubCopilotReportsClient> logger)
        {
            _httpClient = httpClient;
            _httpClientFactory = httpClientFactory;
            _logger = logger;
        }

        private static string BasePath(ReportScope scope, string scopeName) => scope switch
        {
            ReportScope.Enterprise => $"/enterprises/{scopeName}/copilot/metrics/reports",
            ReportScope.Organization => $"/orgs/{scopeName}/copilot/metrics/reports",
            _ => throw new ArgumentOutOfRangeException(nameof(scope))
        };

        private static string AggregatedReportName(ReportScope scope) => scope switch
        {
            ReportScope.Enterprise => "enterprise",
            ReportScope.Organization => "organization",
            _ => throw new ArgumentOutOfRangeException(nameof(scope))
        };

        public Task<List<AggregatedDailyMetrics>> GetAggregatedDailyAsync(ReportScope scope, string scopeName, DateOnly day)
        {
            var requestUri = $"{BasePath(scope, scopeName)}/{AggregatedReportName(scope)}-1-day?day={day:yyyy-MM-dd}";
            return FetchAndParseAsync<AggregatedDailyMetrics>(requestUri);
        }

        public async Task<TwentyEightDayReport<AggregatedDailyMetrics>> GetAggregatedRolling28DayAsync(ReportScope scope, string scopeName)
        {
            var requestUri = $"{BasePath(scope, scopeName)}/{AggregatedReportName(scope)}-28-day/latest";
            return await FetchAndParse28DayAsync<AggregatedDailyMetrics>(requestUri);
        }

        public Task<List<UserDailyMetrics>> GetUsersDailyAsync(ReportScope scope, string scopeName, DateOnly day)
        {
            var requestUri = $"{BasePath(scope, scopeName)}/users-1-day?day={day:yyyy-MM-dd}";
            return FetchAndParseAsync<UserDailyMetrics>(requestUri);
        }

        public async Task<TwentyEightDayReport<UserDailyMetrics>> GetUsersRolling28DayAsync(ReportScope scope, string scopeName)
        {
            var requestUri = $"{BasePath(scope, scopeName)}/users-28-day/latest";
            return await FetchAndParse28DayAsync<UserDailyMetrics>(requestUri);
        }

        public Task<List<UserTeamRecord>> GetUserTeamsDailyAsync(ReportScope scope, string scopeName, DateOnly day)
        {
            var requestUri = $"{BasePath(scope, scopeName)}/user-teams-1-day?day={day:yyyy-MM-dd}";
            return FetchAndParseAsync<UserTeamRecord>(requestUri);
        }

        private async Task<List<T>> FetchAndParseAsync<T>(string requestUri)
        {
            var envelope = await GetEnvelopeAsync(requestUri);
            return await DownloadAndParseAsync<T>(envelope, requestUri);
        }

        private async Task<TwentyEightDayReport<T>> FetchAndParse28DayAsync<T>(string requestUri)
        {
            var envelope = await GetEnvelopeAsync(requestUri);
            var items = await DownloadAndParseAsync<T>(envelope, requestUri);

            var result = new TwentyEightDayReport<T> { DayTotals = items };
            if (envelope != null)
            {
                if (DateOnly.TryParse(envelope.ReportStartDay, out var start))
                {
                    result.ReportStartDay = start;
                }
                if (DateOnly.TryParse(envelope.ReportEndDay, out var end))
                {
                    result.ReportEndDay = end;
                }
            }

            return result;
        }

        private async Task<ReportEnvelope?> GetEnvelopeAsync(string requestUri)
        {
            try
            {
                var response = await _httpClient.GetAsync(requestUri);

                if (response.StatusCode == HttpStatusCode.NoContent)
                {
                    _logger.LogInformation($"No report data available for {requestUri} (204).");
                    return null;
                }

                if (response.StatusCode == HttpStatusCode.NotFound)
                {
                    _logger.LogWarning($"Report not found: {requestUri}. Continuing with available data.");
                    return null;
                }

                if (!response.IsSuccessStatusCode)
                {
                    _logger.LogError($"Error fetching report envelope from {requestUri}: {response.StatusCode}");
                    return null;
                }

                _logger.LogInformation($"Fetched report envelope from {requestUri}");
                return await response.Content.ReadFromJsonAsync<ReportEnvelope>();
            }
            catch (HttpRequestException ex)
            {
                _logger.LogError(ex, $"Error fetching report envelope from {requestUri}");
                return null;
            }
        }

        private async Task<List<T>> DownloadAndParseAsync<T>(ReportEnvelope? envelope, string sourceRequestUri)
        {
            var results = new List<T>();

            if (envelope == null || envelope.DownloadLinks.Count == 0)
            {
                return results;
            }

            // Use a plain, unauthenticated client for the signed download links - they are
            // short-lived pre-signed URLs, not GitHub API endpoints, and must not receive the
            // GitHub PAT/API-version headers. Download immediately (no delay/backoff) to
            // minimize the chance the link expires before we read it; if a link does fail we log
            // and move on rather than retry, since the ingestion cadence re-pulls the trailing
            // window on its next run and will self-heal.
            var downloadClient = _httpClientFactory.CreateClient(ReportDownloadHttpClientName);

            foreach (var link in envelope.DownloadLinks)
            {
                try
                {
                    using var response = await downloadClient.GetAsync(link, HttpCompletionOption.ResponseHeadersRead);
                    if (!response.IsSuccessStatusCode)
                    {
                        _logger.LogWarning($"Failed to download report chunk for {sourceRequestUri} ({response.StatusCode}). The signed link may have expired; it will be retried on the next ingestion run.");
                        continue;
                    }

                    await using var stream = await response.Content.ReadAsStreamAsync();
                    foreach (var item in NdjsonReader.ReadLines<T>(stream, _logger))
                    {
                        results.Add(item);
                    }
                }
                catch (HttpRequestException ex)
                {
                    _logger.LogWarning(ex, $"Error downloading report chunk for {sourceRequestUri}. It will be retried on the next ingestion run.");
                }
            }

            return results;
        }
    }

    /// <summary>
    /// Parses newline-delimited JSON (NDJSON) streams: one JSON object per line, blank lines
    /// tolerated/ignored.
    /// </summary>
    public static class NdjsonReader
    {
        public static IEnumerable<T> ReadLines<T>(Stream stream, ILogger? logger = null)
        {
            using var reader = new StreamReader(stream);
            string? line;
            while ((line = reader.ReadLine()) != null)
            {
                if (string.IsNullOrWhiteSpace(line))
                {
                    continue;
                }

                T? item = default;
                try
                {
                    item = JsonSerializer.Deserialize<T>(line);
                }
                catch (JsonException ex)
                {
                    logger?.LogWarning(ex, "Skipping unparsable NDJSON line while reading report data.");
                    continue;
                }

                if (item != null)
                {
                    yield return item;
                }
            }
        }
    }
}
