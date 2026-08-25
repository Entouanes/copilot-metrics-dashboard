export interface GitHubUser {
    id: number;
    login: string;
    name: string | null;
    node_id: string;
    avatar_url: string;
    gravatar_id: string;
    url: string;
    html_url: string;
    followers_url: string;
    following_url: string;
    gists_url: string;
    starred_url: string;
    subscriptions_url: string;
    organizations_url: string;
    repos_url: string;
    events_url: string;
    received_events_url: string;
    type: string;
    site_admin: boolean;
}

export interface GitHubTeam {
    id: number;
    node_id: string;
    url: string;
    html_url: string;
    name: string;
    slug: string;
    description: string;
    privacy: string;
    notification_setting: string;
    permission: string;
    members_url: string;
    repositories_url: string;
    parent: string | null;
}

export interface GitHubOrganization {
    login: string;
    id: number;
    node_id: string;
    url: string;
    repos_url: string;
    events_url: string;
    hooks_url: string;
    issues_url: string;
    members_url: string;
    public_members_url: string;
    avatar_url: string;
    description: string | null;
}

export interface SeatAssignment {
    created_at: Date;
    updated_at: Date;
    pending_cancellation_date: Date | null;
    last_activity_at: Date;
    last_activity_editor: string;
    plan_type: string;
    assignee: GitHubUser;
    assigning_team: GitHubTeam;
    organization: GitHubOrganization;
}

export interface CopilotSeatsData {
    id: string;
    date: string;
    total_seats: number;
    total_active_seats: number;
    seats: SeatAssignment[];
    enterprise: string | null;
    organization: string | null;
    page: number;
    has_next_page: boolean;
    last_update: string | null;
}

export interface CopilotUsage {
    total_active_users: number;
    total_engaged_users: number;
    total_ide_engaged_users: number;
    total_code_suggestions: number;
    total_code_acceptances: number;
    total_code_lines_suggested: number;
    total_code_lines_accepted: number;
    total_chat_engaged_users: number;
    total_chats: number;
    total_chat_insertion_events: number;
    total_chat_copy_events: number;
    day: string;
    breakdown: Breakdown[];
  }
  
  export interface Breakdown {
    language: string;
    editor: string;
    model: string;
    suggestions_count: number;
    acceptances_count: number;
    lines_suggested: number;
    lines_accepted: number;
    active_users: number;
  }

  export interface CopilotUsageOutput extends CopilotUsage {
    time_frame_week: string;
    time_frame_month: string;
    time_frame_display: string;
  }

  // ---------------------------------------------------------------------------------------
  // Gen-3 Copilot Metrics API models (report-download endpoints, `X-GitHub-Api-Version:
  // 2026-03-10`). These replace the legacy Gen-2 `CopilotMetrics`/`CopilotIDEMetrics`/etc.
  // shapes above, which described the inline-JSON `/copilot/metrics` endpoints GitHub is
  // sunsetting April 2, 2026. Field names mirror the Gen-3 NDJSON report records as documented
  // in the migration spec; some `totals_by_*` breakdown field names are not yet confirmed
  // against a live tenant response, so extra/unknown fields are preserved via an index
  // signature rather than dropped.
  // ---------------------------------------------------------------------------------------

  export interface AiAdoptionPhase {
    phase: string | null;
    phase_number: number | null;
    version: string | null;
  }

  /**
   * A single entry in one of a user's `totals_by_*` breakdown arrays (totals_by_cli,
   * totals_by_copilot_app, totals_by_3rd_party_agent, totals_by_feature, totals_by_ide,
   * totals_by_language_feature, totals_by_language_model, totals_by_model_feature). Only one
   * dimension key (language/ide/model/feature/cli/copilot_app/agent) is populated per entry,
   * depending on which array it came from.
   */
  export interface MetricBreakdownEntry {
    language?: string | null;
    ide?: string | null;
    model?: string | null;
    feature?: string | null;
    cli?: string | null;
    copilot_app?: string | null;
    agent?: string | null;
    user_initiated_interaction_count?: number | null;
    code_generation_activity_count?: number | null;
    code_acceptance_activity_count?: number | null;
    loc_suggested_to_add_sum?: number | null;
    loc_suggested_to_delete_sum?: number | null;
    loc_added_sum?: number | null;
    loc_deleted_sum?: number | null;
    [key: string]: unknown;
  }

  /**
   * One NDJSON record from a `*-users-1-day` or `*-users-28-day/latest` report: a single
   * user's Copilot activity for a single day. `teams` is NOT part of the GitHub API response -
   * it's stamped on by the ingestion pipeline by joining the same day's `user-teams` report,
   * and is used for `ARRAY_CONTAINS(c.teams, @team)` team filtering.
   */
  export interface UserDailyMetrics {
    id?: string;
    user_id: number;
    user_login: string;
    day: string;
    enterprise_id?: string | null;
    organization_id?: string | null;
    ai_credits_used?: number | null;
    ai_adoption_phase?: AiAdoptionPhase | null;
    used_agent?: boolean | null;
    used_chat?: boolean | null;
    used_cli?: boolean | null;
    used_copilot_app?: boolean | null;
    used_copilot_cloud_agent?: boolean | null;
    used_copilot_coding_agent?: boolean | null;
    used_copilot_code_review_active?: boolean | null;
    used_copilot_code_review_passive?: boolean | null;
    user_initiated_interaction_count: number;
    code_generation_activity_count: number;
    code_acceptance_activity_count: number;
    loc_suggested_to_add_sum: number;
    loc_suggested_to_delete_sum: number;
    loc_added_sum: number;
    loc_deleted_sum: number;
    totals_by_cli?: MetricBreakdownEntry[];
    totals_by_copilot_app?: MetricBreakdownEntry[];
    totals_by_3rd_party_agent?: MetricBreakdownEntry[];
    totals_by_feature?: MetricBreakdownEntry[];
    totals_by_ide?: MetricBreakdownEntry[];
    totals_by_language_feature?: MetricBreakdownEntry[];
    totals_by_language_model?: MetricBreakdownEntry[];
    totals_by_model_feature?: MetricBreakdownEntry[];
    teams?: string[];
  }

  export interface PullRequestAggregate {
    created_count?: number | null;
    merged_count?: number | null;
    reviewed_count?: number | null;
    copilot_authored_count?: number | null;
    copilot_reviewed_count?: number | null;
    median_minutes_to_merge?: number | null;
  }

  export interface AiAdoptionPhaseTotal {
    phase?: string | null;
    phase_number?: number | null;
    average_ai_credits_used?: number | null;
  }

  /**
   * One NDJSON record from an `*-enterprise-1-day`/`*-organization-1-day` or `*-28-day/latest`
   * aggregated report: enterprise- or organization-wide totals for a single day. No
   * `user_id`/`used_*` fields - this is a pre-aggregated cohort record, not per-user activity.
   */
  export interface AggregatedDailyMetrics {
    id?: string;
    day: string;
    enterprise_id?: string | null;
    organization_id?: string | null;
    daily_active_users?: number | null;
    weekly_active_users?: number | null;
    monthly_active_users?: number | null;
    daily_active_cli_users?: number | null;
    daily_active_copilot_app_users?: number | null;
    daily_active_copilot_cloud_agent_users?: number | null;
    daily_active_copilot_code_review_users?: number | null;
    daily_passive_copilot_code_review_users?: number | null;
    pull_requests?: PullRequestAggregate | null;
    totals_by_ai_adoption_phase?: AiAdoptionPhaseTotal[];
  }

  /**
   * One NDJSON record from a `*-user-teams-1-day` report: a single user's membership in a
   * single team on a single day - a pure join table, not activity data. Teams with fewer than
   * 5 seated Copilot users are excluded from this report entirely by GitHub. There is no
   * pre-aggregated team-level metrics report in Gen-3; team metrics are reconstructed by
   * joining this against `UserDailyMetrics` on `(user_id, day)`.
   */
  export interface UserTeamRecord {
    user_id: number;
    user_login: string;
    day: string;
    enterprise_id?: string | null;
    organization_id?: string | null;
    team_id: number;
    slug: string;
  }

  /**
   * The small JSON envelope returned by every `GET .../copilot/metrics/reports/{report}`
   * endpoint. The actual data is NOT in this response - it must be downloaded (as NDJSON) from
   * each URL in `download_links` before the signed link expires.
   */
  export interface ReportEnvelope {
    download_links: string[];
    /** Present on single-day (`*-1-day`) report envelopes. */
    report_day?: string;
    /** Present on rolling 28-day (`*-28-day/latest`) report envelopes. */
    report_start_day?: string;
    report_end_day?: string;
  }
  