import { featuresEnvConfig } from "@/services/env-service";
import { format, startOfWeek, parse, isValid } from "date-fns";
import { UserDailyMetrics, CopilotUsageOutput, Breakdown } from "@/features/common/models";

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
 * - `total_chats` / `total_chat_insertion_events` / `total_chat_copy_events` have no documented
 *   Gen-3 per-day equivalent (the API exposes a `used_chat` boolean and generic interaction
 *   counters, not chat-specific insertion/copy counts) and are set to 0. The Chat acceptance
 *   rate / chat suggestions charts will show flat zero until GitHub exposes an equivalent
 *   counter - this is a known, documented capability gap from the migration, not a bug.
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
      // No documented Gen-3 per-day equivalent - see doc comment above.
      total_chats: 0,
      total_chat_insertion_events: 0,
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