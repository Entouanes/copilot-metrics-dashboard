using System.Reflection;
using System.Text.Json;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Microsoft.CopilotDashboard.DataIngestion.Models;
using Microsoft.CopilotDashboard.DataIngestion.Services;

namespace Microsoft.CopilotDashboard.DataIngestion.Functions;

/// <summary>
/// Output binding wrapper: the isolated Azure Functions worker supports multiple Cosmos DB
/// output bindings from a single function by attaching one <see cref="CosmosDBOutputAttribute"/>
/// per property on the function's return type.
/// </summary>
public class CopilotReportsIngestionOutput
{
    [CosmosDBOutput(databaseName: "platform-engineering", containerName: "user_metrics_history", Connection = "AZURE_COSMOSDB_ENDPOINT", CreateIfNotExists = true)]
    public List<UserDailyMetrics> UserMetrics { get; set; } = new();

    [CosmosDBOutput(databaseName: "platform-engineering", containerName: "aggregated_metrics_history", Connection = "AZURE_COSMOSDB_ENDPOINT", CreateIfNotExists = true)]
    public List<AggregatedDailyMetrics> AggregatedMetrics { get; set; } = new();
}

/// <summary>
/// Ingests GitHub Copilot metrics from the Gen-3 report-download API
/// (replaces the retired <c>CopilotMetricsIngestion</c>/Gen-2 pipeline).
///
/// Each run:
///  1. Pulls the trailing 28-day per-user and aggregated reports in one call each - this
///     re-fetches (and upserts, since Cosmos doc ids are deterministic) the whole window every
///     run, which self-heals the "IDE telemetry finalizes ~3 UTC days late" lag without any
///     bespoke retry/backfill logic.
///  2. `user-teams` has no 28-day report, so it is fetched per-day over the same window.
///  3. Each user's daily record is stamped with the team slugs it belonged to that day (joined
///     in-memory), so team-scoped queries/filters downstream never need a live cross-container
///     join and never risk double-counting users who belong to multiple teams.
/// </summary>
public class CopilotReportsIngestion
{
    private readonly ILogger _logger;
    private readonly GitHubCopilotReportsClient _reportsClient;
    private readonly IOptions<GithubMetricsApiOptions> _options;

    public CopilotReportsIngestion(
        ILogger<CopilotReportsIngestion> logger,
        GitHubCopilotReportsClient reportsClient,
        IOptions<GithubMetricsApiOptions> options)
    {
        _logger = logger;
        _reportsClient = reportsClient;
        _options = options;
    }

    [Function("GitHubCopilotReportsIngestion")]
    public async Task<CopilotReportsIngestionOutput> Run([TimerTrigger("0 0 * * * *")] TimerInfo myTimer)
    {
        _logger.LogInformation($"GitHubCopilotReportsIngestion timer trigger function executed at: {DateTime.Now}");

        var (scope, scopeName) = ResolveScope();

        List<UserDailyMetrics> users;
        List<AggregatedDailyMetrics> aggregated;
        List<UserTeamRecord> userTeams;

        if (_options.Value.UseTestData)
        {
            (users, aggregated, userTeams) = LoadTestData(scope, scopeName);
        }
        else
        {
            var usersReport = await _reportsClient.GetUsersRolling28DayAsync(scope, scopeName);
            var aggregatedReport = await _reportsClient.GetAggregatedRolling28DayAsync(scope, scopeName);
            users = usersReport.DayTotals;
            aggregated = aggregatedReport.DayTotals;

            var days = users.Select(u => u.Day)
                .Concat(aggregated.Select(a => a.Day))
                .Distinct()
                .OrderBy(d => d)
                .ToList();

            userTeams = new List<UserTeamRecord>();
            foreach (var day in days)
            {
                var dayTeams = await _reportsClient.GetUserTeamsDailyAsync(scope, scopeName, day);
                userTeams.AddRange(dayTeams);
            }
        }

        TagUsersWithTeams(users, userTeams);

        _logger.LogInformation($"Ingested {users.Count} per-user records, {aggregated.Count} aggregated records and {userTeams.Count} user-team rows.");

        if (myTimer.ScheduleStatus is not null)
        {
            _logger.LogInformation($"Finished ingestion. Next timer schedule at: {myTimer.ScheduleStatus.Next}");
        }

        return new CopilotReportsIngestionOutput
        {
            UserMetrics = users,
            AggregatedMetrics = aggregated
        };
    }

    internal static (ReportScope Scope, string ScopeName) ResolveScope()
    {
        var scope = Environment.GetEnvironmentVariable("GITHUB_API_SCOPE");
        if (!string.IsNullOrWhiteSpace(scope) && scope == "enterprise")
        {
            return (ReportScope.Enterprise, Environment.GetEnvironmentVariable("GITHUB_ENTERPRISE")!);
        }

        return (ReportScope.Organization, Environment.GetEnvironmentVariable("GITHUB_ORGANIZATION")!);
    }

    /// <summary>
    /// Joins each user's daily record with that day's user-teams rows on user_id, stamping the
    /// matching team slugs onto the user record. This is the ONLY place team membership is
    /// resolved - downstream Cosmos queries just filter on the resulting `teams` array.
    /// </summary>
    internal static void TagUsersWithTeams(List<UserDailyMetrics> users, List<UserTeamRecord> userTeams)
    {
        var teamsByUserAndDay = userTeams
            .GroupBy(t => (t.UserId, t.Day))
            .ToDictionary(g => g.Key, g => g.Select(t => t.Slug).Distinct().ToList());

        foreach (var user in users)
        {
            if (teamsByUserAndDay.TryGetValue((user.UserId, user.Day), out var slugs))
            {
                user.Teams = slugs;
            }
        }
    }

    private static (List<UserDailyMetrics>, List<AggregatedDailyMetrics>, List<UserTeamRecord>) LoadTestData(ReportScope scope, string scopeName)
    {
        var users = ReadEmbeddedJson<List<UserDailyMetrics>>("Microsoft.CopilotDashboard.DataIngestion.TestData.users_daily.json") ?? new();
        var aggregated = ReadEmbeddedJson<List<AggregatedDailyMetrics>>("Microsoft.CopilotDashboard.DataIngestion.TestData.aggregated_daily.json") ?? new();
        var userTeams = ReadEmbeddedJson<List<UserTeamRecord>>("Microsoft.CopilotDashboard.DataIngestion.TestData.user_teams_daily.json") ?? new();

        foreach (var user in users)
        {
            if (scope == ReportScope.Enterprise)
            {
                user.EnterpriseId = scopeName;
                user.OrganizationId = null;
            }
            else
            {
                user.OrganizationId = scopeName;
            }
        }

        foreach (var agg in aggregated)
        {
            if (scope == ReportScope.Enterprise)
            {
                agg.EnterpriseId = scopeName;
                agg.OrganizationId = null;
            }
            else
            {
                agg.OrganizationId = scopeName;
            }
        }

        return (users, aggregated, userTeams);
    }

    private static T? ReadEmbeddedJson<T>(string resourceName)
    {
        using var stream = typeof(CopilotReportsIngestion).Assembly.GetManifestResourceStream(resourceName);
        if (stream == null)
        {
            return default;
        }

        return JsonSerializer.Deserialize<T>(stream);
    }
}
