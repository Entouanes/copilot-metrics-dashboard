import { featuresEnvConfig } from "@/services/env-service";
import { format, startOfWeek, parse, isValid } from "date-fns";
import { UserDailyMetrics, CopilotUsageOutput, Breakdown } from "@/features/common/models";

/**
 * Values of the `feature` dimension (in `totals_by_feature`/`totals_by_language_feature`/etc.)
 * that represent chat activity - inline chat and every chat-panel mode. Used to derive
 * `total_chats`/`total_chat_insertion_events` below. See
 * https://docs.github.com/en/copilot/reference/copilot-usage-metrics/copilot-usage-metrics#breakdown-dimension-values
 */
const CHAT_FEATURE_VALUES = new Set([
  "chat_inline",
  "chat_panel_ask_mode",
  "chat_panel_edit_mode",
  "chat_panel_agent_mode",
  "chat_panel_plan_mode",
  "chat_panel_custom_mode",
  "chat_panel_unknown_mode",
]);

/**
 * Aggregates Gen-3 per-user daily Copilot activity records into the dashboard's existing
 * per-day `CopilotUsageOutput`/`Breakdown` shape (kept unchanged from the Gen-2 era so every
 * chart component continues to work unmodified).
 *
 * Notes on the aggregation (see README "Gen-3 migration notes" for the full reconciliation
 * write-up):
 * - `total_active_users` = distinct users present in the report for that day (GitHub's Gen-3
 *   per-user reports only include users with some Copilot activity that day).
 * - `total_engaged_users` = distinct users with a non-zero interaction/generation/acceptance
 *   counter (a narrower "did something" set than `total_active_users`, which also has "just
 *   received a suggestion" style passive rows in some Gen-3 tenants).
 * - `total_ide_engaged_users` = distinct users with at least one `totals_by_ide` entry.
 * - `total_chat_engaged_users` = distinct users with `used_chat === true`.
 * - `total_chats` / `total_chat_insertion_events` are derived from `totals_by_feature` entries
 *   whose `feature` value is a chat mode (`chat_inline`, `chat_panel_*_mode` - see
 *   `CHAT_FEATURE_VALUES`): `user_initiated_interaction_count` sums to `total_chats`, and
 *   `code_acceptance_activity_count` sums to `total_chat_insertion_events`. Gen-3 does not split
 *   "inserted into editor" vs. "copied" acceptances the way Gen-2 did - `code_acceptance_activity_count`
 *   is a single combined counter for all built-in accept actions (apply/insert/copy). That
 *   specific split is genuinely unavailable, so the combined count is reported as
 *   `total_chat_insertion_events` and `total_chat_copy_events` is fixed at `0` (see README "Known
 *   capability gaps" and the chat chart's updated labels/description).
 * - `breakdown` rows are built from two independent Gen-3 arrays that are NOT a strict
 *   hierarchy (unlike Gen-2's editor > model > language tree): `totals_by_language_feature`
 *   (language dimension) supplies the row that carries suggestion/acceptance/LOC counts, and
 *   `totals_by_ide` (editor dimension) supplies `active_users` only, with counts left at 0, so
 *   summing the whole `breakdown` array for stat totals never double-counts. `model` is left
 *   empty since no chart currently reads it.
 */
export const applyTimeFrameLabel = (
  data: UserDailyMetrics[]
): CopilotUsageOutput[] => {
  const byDay = new Map<string, UserDailyMetrics[]>();
  data.forEach((item) => {
    const existing = byDay.get(item.day);
    if (existing) {
      existing.push(item);
    } else {
      byDay.set(item.day, [item]);
    }
  });

  const days = Array.from(byDay.keys()).sort(
    (a, b) => new Date(a).getTime() - new Date(b).getTime()
  );

  return days.map((day) => {
    const users = byDay.get(day)!;

    const activeUserIds = new Set<number>();
    const engagedUserIds = new Set<number>();
    const ideEngagedUserIds = new Set<number>();
    const chatEngagedUserIds = new Set<number>();

    let totalCodeSuggestions = 0;
    let totalCodeAcceptances = 0;
    let totalCodeLinesSuggested = 0;
    let totalCodeLinesAccepted = 0;
    let totalChats = 0;
    let totalChatAcceptedActions = 0;

    const languageBreakdown = new Map<
      string,
      {
        suggestions_count: number;
        acceptances_count: number;
        lines_suggested: number;
        lines_accepted: number;
        users: Set<number>;
      }
    >();
    const ideBreakdown = new Map<string, Set<number>>();

    users.forEach((user) => {
      activeUserIds.add(user.user_id);

      if (
        (user.user_initiated_interaction_count || 0) > 0 ||
        (user.code_generation_activity_count || 0) > 0 ||
        (user.code_acceptance_activity_count || 0) > 0
      ) {
        engagedUserIds.add(user.user_id);
      }

      if ((user.totals_by_ide || []).length > 0) {
        ideEngagedUserIds.add(user.user_id);
      }

      if (user.used_chat) {
        chatEngagedUserIds.add(user.user_id);
      }

      totalCodeSuggestions += user.code_generation_activity_count || 0;
      totalCodeAcceptances += user.code_acceptance_activity_count || 0;
      totalCodeLinesSuggested +=
        (user.loc_suggested_to_add_sum || 0) +
        (user.loc_suggested_to_delete_sum || 0);
      totalCodeLinesAccepted +=
        (user.loc_added_sum || 0) + (user.loc_deleted_sum || 0);

      (user.totals_by_feature || []).forEach((entry) => {
        if (entry.feature && CHAT_FEATURE_VALUES.has(entry.feature)) {
          totalChats += entry.user_initiated_interaction_count || 0;
          totalChatAcceptedActions += entry.code_acceptance_activity_count || 0;
        }
      });

      (user.totals_by_language_feature || []).forEach((entry) => {
        const language = entry.language || "unknown";
        const bucket = languageBreakdown.get(language) || {
          suggestions_count: 0,
          acceptances_count: 0,
          lines_suggested: 0,
          lines_accepted: 0,
          users: new Set<number>(),
        };
        bucket.suggestions_count += entry.code_generation_activity_count || 0;
        bucket.acceptances_count += entry.code_acceptance_activity_count || 0;
        bucket.lines_suggested +=
          (entry.loc_suggested_to_add_sum || 0) +
          (entry.loc_suggested_to_delete_sum || 0);
        bucket.lines_accepted +=
          (entry.loc_added_sum || 0) + (entry.loc_deleted_sum || 0);
        bucket.users.add(user.user_id);
        languageBreakdown.set(language, bucket);
      });

      (user.totals_by_ide || []).forEach((entry) => {
        const ide = entry.ide || "unknown";
        const bucket = ideBreakdown.get(ide) || new Set<number>();
        bucket.add(user.user_id);
        ideBreakdown.set(ide, bucket);
      });
    });

    const breakdowns: Breakdown[] = [];

    languageBreakdown.forEach((bucket, language) => {
      breakdowns.push({
        language,
        editor: "",
        model: "",
        suggestions_count: bucket.suggestions_count,
        acceptances_count: bucket.acceptances_count,
        lines_suggested: bucket.lines_suggested,
        lines_accepted: bucket.lines_accepted,
        active_users: bucket.users.size,
      });
    });

    ideBreakdown.forEach((userIds, ide) => {
      breakdowns.push({
        language: "",
        editor: ide.toLowerCase(),
        model: "",
        suggestions_count: 0,
        acceptances_count: 0,
        lines_suggested: 0,
        lines_accepted: 0,
        active_users: userIds.size,
      });
    });

    const date = new Date(day);
    const weekStart = startOfWeek(date, { weekStartsOn: 1 });
    const weekIdentifier = format(weekStart, "MMM dd");
    const monthIdentifier = format(date, "MMM yy");

    const output: CopilotUsageOutput = {
      total_active_users: activeUserIds.size,
      total_engaged_users: engagedUserIds.size,
      total_ide_engaged_users: ideEngagedUserIds.size,
      total_code_suggestions: totalCodeSuggestions,
      total_code_acceptances: totalCodeAcceptances,
      total_code_lines_suggested: totalCodeLinesSuggested,
      total_code_lines_accepted: totalCodeLinesAccepted,
      total_chat_engaged_users: chatEngagedUserIds.size,
      total_chats: totalChats,
      // Gen-3's `code_acceptance_activity_count` combines "applied/inserted" and "copied"
      // acceptances into a single counter - see doc comment above. `total_chat_copy_events` is
      // fixed at 0 since that specific split no longer exists in the API.
      total_chat_insertion_events: totalChatAcceptedActions,
      total_chat_copy_events: 0,
      day,
      breakdown: breakdowns,
      time_frame_week: weekIdentifier,
      time_frame_month: monthIdentifier,
      time_frame_display: weekIdentifier,
    };

    return output;
  });
};

export const getFeatures = () => {
  const features = featuresEnvConfig();
  if (features.status !== "OK") {
    return {
      dashboard: true,
      seats: true
    }
  }
  return features.response;
}

export const formatDate = (date: string) => {
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
};

export const parseDate = (dateStr: string | null) => {
  if (!dateStr) return null;
  const parsed = parse(dateStr, 'yyyy-MM-dd', new Date());
  return isValid(parsed) ? parsed : null;
};

export const stringIsNullOrEmpty = (str: string | null | undefined) => {
  return str === null || str === undefined || str === "";
};

export const getNextUrlFromLinkHeader = (linkHeader: string | null): string | null => {
  if (!linkHeader) return null;

  const links = linkHeader.split(',');
  for (const link of links) {
    const match = link.match(/<([^>]+)>;\s*rel="([^"]+)"/);
    if (match && match[2] === 'next') {
      return match[1];
    }
  }
  return null;
}