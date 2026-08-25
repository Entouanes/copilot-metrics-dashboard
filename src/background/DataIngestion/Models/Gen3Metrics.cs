using System.Text.Json;
using System.Text.Json.Serialization;

namespace Microsoft.CopilotDashboard.DataIngestion.Models;

/// <summary>
/// Identifies whether a Gen-3 report request targets an enterprise or an organization.
/// </summary>
public enum ReportScope
{
    Enterprise,
    Organization
}

/// <summary>
/// The small JSON envelope returned by every
/// `GET .../copilot/metrics/reports/{report}` endpoint. The actual data is NOT in this
/// response - it must be downloaded (as NDJSON) from each URL in <see cref="DownloadLinks"/>
/// before the signed link expires.
/// </summary>
public class ReportEnvelope
{
    [JsonPropertyName("download_links")]
    public List<string> DownloadLinks { get; set; } = new();

    /// <summary>Present on single-day (`*-1-day`) report envelopes.</summary>
    [JsonPropertyName("report_day")]
    public string? ReportDay { get; set; }

    /// <summary>Present on rolling 28-day (`*-28-day/latest`) report envelopes.</summary>
    [JsonPropertyName("report_start_day")]
    public string? ReportStartDay { get; set; }

    [JsonPropertyName("report_end_day")]
    public string? ReportEndDay { get; set; }
}

public class AiAdoptionPhase
{
    [JsonPropertyName("phase")]
    public string? Phase { get; set; }

    [JsonPropertyName("phase_number")]
    public int? PhaseNumber { get; set; }

    [JsonPropertyName("version")]
    public string? Version { get; set; }
}

/// <summary>
/// A single entry in one of a user's `totals_by_*` breakdown arrays
/// (totals_by_cli, totals_by_copilot_app, totals_by_3rd_party_agent, totals_by_feature,
/// totals_by_ide, totals_by_language_feature, totals_by_language_model, totals_by_model_feature).
///
/// NOTE: GitHub has not finalized/published the exact per-array field names for the Gen-3
/// report NDJSON payloads at the time this was written, so this type models the dimension
/// keys and activity counters we could confirm (mirroring the per-user top-level counters),
/// and captures everything else via <see cref="Extra"/> so no data is silently dropped if the
/// live field names differ slightly. Adjust the named properties below once verified against a
/// real tenant's report output.
/// </summary>
public class MetricBreakdownEntry
{
    [JsonPropertyName("language")]
    public string? Language { get; set; }

    [JsonPropertyName("ide")]
    public string? Ide { get; set; }

    [JsonPropertyName("model")]
    public string? Model { get; set; }

    [JsonPropertyName("feature")]
    public string? Feature { get; set; }

    [JsonPropertyName("cli")]
    public string? Cli { get; set; }

    [JsonPropertyName("copilot_app")]
    public string? CopilotApp { get; set; }

    [JsonPropertyName("agent")]
    public string? Agent { get; set; }

    [JsonPropertyName("user_initiated_interaction_count")]
    public int? UserInitiatedInteractionCount { get; set; }

    [JsonPropertyName("code_generation_activity_count")]
    public int? CodeGenerationActivityCount { get; set; }

    [JsonPropertyName("code_acceptance_activity_count")]
    public int? CodeAcceptanceActivityCount { get; set; }

    [JsonPropertyName("loc_suggested_to_add_sum")]
    public int? LocSuggestedToAddSum { get; set; }

    [JsonPropertyName("loc_suggested_to_delete_sum")]
    public int? LocSuggestedToDeleteSum { get; set; }

    [JsonPropertyName("loc_added_sum")]
    public int? LocAddedSum { get; set; }

    [JsonPropertyName("loc_deleted_sum")]
    public int? LocDeletedSum { get; set; }

    /// <summary>Captures any fields not explicitly modeled above, losslessly.</summary>
    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Extra { get; set; }
}

/// <summary>
/// One NDJSON record from a `*-users-1-day` or `*-users-28-day/latest` report: a single
/// user's Copilot activity for a single day.
/// </summary>
public class UserDailyMetrics
{
    [JsonPropertyName("user_id")]
    public long UserId { get; set; }

    [JsonPropertyName("user_login")]
    public string UserLogin { get; set; } = string.Empty;

    [JsonPropertyName("day")]
    public DateOnly Day { get; set; }

    [JsonPropertyName("enterprise_id")]
    public string? EnterpriseId { get; set; }

    [JsonPropertyName("organization_id")]
    public string? OrganizationId { get; set; }

    [JsonPropertyName("ai_credits_used")]
    public double? AiCreditsUsed { get; set; }

    [JsonPropertyName("ai_adoption_phase")]
    public AiAdoptionPhase? AiAdoptionPhase { get; set; }

    [JsonPropertyName("used_agent")]
    public bool? UsedAgent { get; set; }

    [JsonPropertyName("used_chat")]
    public bool? UsedChat { get; set; }

    [JsonPropertyName("used_cli")]
    public bool? UsedCli { get; set; }

    [JsonPropertyName("used_copilot_app")]
    public bool? UsedCopilotApp { get; set; }

    [JsonPropertyName("used_copilot_cloud_agent")]
    public bool? UsedCopilotCloudAgent { get; set; }

    [JsonPropertyName("used_copilot_coding_agent")]
    public bool? UsedCopilotCodingAgent { get; set; }

    [JsonPropertyName("used_copilot_code_review_active")]
    public bool? UsedCopilotCodeReviewActive { get; set; }

    [JsonPropertyName("used_copilot_code_review_passive")]
    public bool? UsedCopilotCodeReviewPassive { get; set; }

    [JsonPropertyName("user_initiated_interaction_count")]
    public int UserInitiatedInteractionCount { get; set; }

    [JsonPropertyName("code_generation_activity_count")]
    public int CodeGenerationActivityCount { get; set; }

    [JsonPropertyName("code_acceptance_activity_count")]
    public int CodeAcceptanceActivityCount { get; set; }

    [JsonPropertyName("loc_suggested_to_add_sum")]
    public int LocSuggestedToAddSum { get; set; }

    [JsonPropertyName("loc_suggested_to_delete_sum")]
    public int LocSuggestedToDeleteSum { get; set; }

    [JsonPropertyName("loc_added_sum")]
    public int LocAddedSum { get; set; }

    [JsonPropertyName("loc_deleted_sum")]
    public int LocDeletedSum { get; set; }

    [JsonPropertyName("totals_by_cli")]
    public List<MetricBreakdownEntry> TotalsByCli { get; set; } = new();

    [JsonPropertyName("totals_by_copilot_app")]
    public List<MetricBreakdownEntry> TotalsByCopilotApp { get; set; } = new();

    [JsonPropertyName("totals_by_3rd_party_agent")]
    public List<MetricBreakdownEntry> TotalsBy3rdPartyAgent { get; set; } = new();

    [JsonPropertyName("totals_by_feature")]
    public List<MetricBreakdownEntry> TotalsByFeature { get; set; } = new();

    [JsonPropertyName("totals_by_ide")]
    public List<MetricBreakdownEntry> TotalsByIde { get; set; } = new();

    [JsonPropertyName("totals_by_language_feature")]
    public List<MetricBreakdownEntry> TotalsByLanguageFeature { get; set; } = new();

    [JsonPropertyName("totals_by_language_model")]
    public List<MetricBreakdownEntry> TotalsByLanguageModel { get; set; } = new();

    [JsonPropertyName("totals_by_model_feature")]
    public List<MetricBreakdownEntry> TotalsByModelFeature { get; set; } = new();

    /// <summary>
    /// Team slugs this user belonged to on <see cref="Day"/>, populated during ingestion by
    /// joining the same day's user-teams report - NOT part of the GitHub API response.
    /// </summary>
    [JsonPropertyName("teams")]
    public List<string> Teams { get; set; } = new();

    [JsonPropertyName("last_update")]
    public DateTime LastUpdate { get; set; } = DateTime.UtcNow;

    /// <summary>Housekeeping fields GitHub includes (etl_id, day_partition, entity_id_partition, ...) that we don't need but must not lose silently.</summary>
    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Extra { get; set; }

    [JsonPropertyName("id")]
    public string Id => $"{Day:yyyy-MM-dd}-{(EnterpriseId ?? OrganizationId ?? "XXX")}-USER-{UserId}";
}

public class PullRequestAggregate
{
    [JsonPropertyName("created_count")]
    public int? CreatedCount { get; set; }

    [JsonPropertyName("merged_count")]
    public int? MergedCount { get; set; }

    [JsonPropertyName("reviewed_count")]
    public int? ReviewedCount { get; set; }

    [JsonPropertyName("copilot_authored_count")]
    public int? CopilotAuthoredCount { get; set; }

    [JsonPropertyName("copilot_reviewed_count")]
    public int? CopilotReviewedCount { get; set; }

    [JsonPropertyName("median_minutes_to_merge")]
    public double? MedianMinutesToMerge { get; set; }

    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Extra { get; set; }
}

public class AiAdoptionPhaseTotal
{
    [JsonPropertyName("phase")]
    public string? Phase { get; set; }

    [JsonPropertyName("phase_number")]
    public int? PhaseNumber { get; set; }

    [JsonPropertyName("average_ai_credits_used")]
    public double? AverageAiCreditsUsed { get; set; }

    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Extra { get; set; }
}

/// <summary>
/// One NDJSON record from an `*-enterprise-1-day`/`*-organization-1-day` or
/// `*-28-day/latest` aggregated report: enterprise- or organization-wide totals for a single
/// day.
/// </summary>
public class AggregatedDailyMetrics
{
    [JsonPropertyName("day")]
    public DateOnly Day { get; set; }

    [JsonPropertyName("enterprise_id")]
    public string? EnterpriseId { get; set; }

    [JsonPropertyName("organization_id")]
    public string? OrganizationId { get; set; }

    [JsonPropertyName("daily_active_users")]
    public int? DailyActiveUsers { get; set; }

    [JsonPropertyName("weekly_active_users")]
    public int? WeeklyActiveUsers { get; set; }

    [JsonPropertyName("monthly_active_users")]
    public int? MonthlyActiveUsers { get; set; }

    [JsonPropertyName("daily_active_cli_users")]
    public int? DailyActiveCliUsers { get; set; }

    [JsonPropertyName("daily_active_copilot_app_users")]
    public int? DailyActiveCopilotAppUsers { get; set; }

    [JsonPropertyName("daily_active_copilot_cloud_agent_users")]
    public int? DailyActiveCopilotCloudAgentUsers { get; set; }

    [JsonPropertyName("daily_active_copilot_code_review_users")]
    public int? DailyActiveCopilotCodeReviewUsers { get; set; }

    [JsonPropertyName("daily_passive_copilot_code_review_users")]
    public int? DailyPassiveCopilotCodeReviewUsers { get; set; }

    [JsonPropertyName("pull_requests")]
    public PullRequestAggregate? PullRequests { get; set; }

    [JsonPropertyName("totals_by_ai_adoption_phase")]
    public List<AiAdoptionPhaseTotal> TotalsByAiAdoptionPhase { get; set; } = new();

    [JsonPropertyName("last_update")]
    public DateTime LastUpdate { get; set; } = DateTime.UtcNow;

    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Extra { get; set; }

    [JsonPropertyName("id")]
    public string Id => $"{Day:yyyy-MM-dd}-{(EnterpriseId ?? OrganizationId ?? "XXX")}-AGG";
}

/// <summary>
/// One NDJSON record from a `*-user-teams-1-day` report: a single user's membership in a
/// single team on a single day. Teams with fewer than 5 seated Copilot users are excluded from
/// this report entirely by GitHub.
/// </summary>
public class UserTeamRecord
{
    [JsonPropertyName("user_id")]
    public long UserId { get; set; }

    [JsonPropertyName("user_login")]
    public string UserLogin { get; set; } = string.Empty;

    [JsonPropertyName("day")]
    public DateOnly Day { get; set; }

    [JsonPropertyName("enterprise_id")]
    public string? EnterpriseId { get; set; }

    [JsonPropertyName("organization_id")]
    public string? OrganizationId { get; set; }

    [JsonPropertyName("team_id")]
    public long TeamId { get; set; }

    [JsonPropertyName("slug")]
    public string Slug { get; set; } = string.Empty;

    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Extra { get; set; }
}

/// <summary>
/// Wrapper describing the "day_totals" concept documented for rolling 28-day reports:
/// conceptually a rolling window of daily records. In practice, each NDJSON line downloaded
/// for a 28-day report is itself one fully-formed daily record (one per day for aggregated
/// reports, one per user per day for the users report) - so consumers should parse the NDJSON
/// stream directly into <c>List&lt;T&gt;</c> using <see cref="NdjsonReader"/> rather than
/// expecting this wrapper type to appear literally in the downloaded payload. This type is kept
/// for documentation purposes and for callers that want to carry the report's start/end day
/// alongside the parsed line items.
/// </summary>
/// <typeparam name="T">AggregatedDailyMetrics or UserDailyMetrics.</typeparam>
public class TwentyEightDayReport<T>
{
    public DateOnly ReportStartDay { get; set; }
    public DateOnly ReportEndDay { get; set; }
    public List<T> DayTotals { get; set; } = new();
}
