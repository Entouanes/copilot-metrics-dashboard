import { UserDailyMetrics } from "@/features/common/models";

/**
 * Representative Gen-3 per-user daily activity rows (the shape returned, one line at a time,
 * by the `*-users-1-day`/`*-users-28-day/latest` NDJSON reports) used as fallback/demo data and
 * by the chart unit tests. Two days are represented:
 *
 * - "2024-06-24": 4 users total. user-1 and user-4 have code-generation activity (100/80 and
 *   50/40 suggestions/acceptances - 150 suggested, 120 accepted overall, an even 80% acceptance
 *   rate on both the count and LOC axes). user-1 and user-3 are also chat-engaged, each with a
 *   `totals_by_feature` entry for a chat mode (10 chat interactions / 6 accepted actions for
 *   user-1, 3 / 2 for user-3 - 13 total chats, 8 total chat-accepted actions for the day) so the
 *   chat-derivation logic in `applyTimeFrameLabel` has real, non-zero data to aggregate. user-2 is
 *   present (active) but has no activity of any kind (not engaged, not chat, no IDE).
 * - "2024-07-22": 2 users total. user-1 has code-generation activity (80 suggested / 30
 *   accepted - 37.5% acceptance rate) and no chat activity (`totals_by_feature` empty). user-2 is
 *   present but inactive.
 */
export const sampleData: UserDailyMetrics[] = [
  {
    user_id: 1,
    user_login: "user-1",
    day: "2024-06-24",
    used_chat: true,
    user_initiated_interaction_count: 10,
    code_generation_activity_count: 100,
    code_acceptance_activity_count: 80,
    loc_suggested_to_add_sum: 100,
    loc_suggested_to_delete_sum: 0,
    loc_added_sum: 80,
    loc_deleted_sum: 0,
    totals_by_language_feature: [
      {
        language: "python",
        code_generation_activity_count: 100,
        code_acceptance_activity_count: 80,
        loc_suggested_to_add_sum: 100,
        loc_suggested_to_delete_sum: 0,
        loc_added_sum: 80,
        loc_deleted_sum: 0,
      },
    ],
    totals_by_feature: [
      {
        feature: "chat_panel_ask_mode",
        user_initiated_interaction_count: 10,
        code_acceptance_activity_count: 6,
      },
    ],
    totals_by_ide: [{ ide: "vscode" }],
  },
  {
    user_id: 2,
    user_login: "user-2",
    day: "2024-06-24",
    used_chat: false,
    user_initiated_interaction_count: 0,
    code_generation_activity_count: 0,
    code_acceptance_activity_count: 0,
    loc_suggested_to_add_sum: 0,
    loc_suggested_to_delete_sum: 0,
    loc_added_sum: 0,
    loc_deleted_sum: 0,
    totals_by_language_feature: [],
    totals_by_feature: [],
    totals_by_ide: [],
  },
  {
    user_id: 3,
    user_login: "user-3",
    day: "2024-06-24",
    used_chat: true,
    user_initiated_interaction_count: 3,
    code_generation_activity_count: 0,
    code_acceptance_activity_count: 0,
    loc_suggested_to_add_sum: 0,
    loc_suggested_to_delete_sum: 0,
    loc_added_sum: 0,
    loc_deleted_sum: 0,
    totals_by_language_feature: [],
    totals_by_feature: [
      {
        feature: "chat_inline",
        user_initiated_interaction_count: 3,
        code_acceptance_activity_count: 2,
      },
    ],
    totals_by_ide: [{ ide: "neovim" }],
  },
  {
    user_id: 4,
    user_login: "user-4",
    day: "2024-06-24",
    used_chat: false,
    user_initiated_interaction_count: 0,
    code_generation_activity_count: 50,
    code_acceptance_activity_count: 40,
    loc_suggested_to_add_sum: 50,
    loc_suggested_to_delete_sum: 0,
    loc_added_sum: 40,
    loc_deleted_sum: 0,
    totals_by_language_feature: [
      {
        language: "ruby",
        code_generation_activity_count: 50,
        code_acceptance_activity_count: 40,
        loc_suggested_to_add_sum: 50,
        loc_suggested_to_delete_sum: 0,
        loc_added_sum: 40,
        loc_deleted_sum: 0,
      },
    ],
    totals_by_ide: [{ ide: "vscode" }],
  },
  {
    user_id: 1,
    user_login: "user-1",
    day: "2024-07-22",
    used_chat: false,
    user_initiated_interaction_count: 1,
    code_generation_activity_count: 80,
    code_acceptance_activity_count: 30,
    loc_suggested_to_add_sum: 80,
    loc_suggested_to_delete_sum: 0,
    loc_added_sum: 30,
    loc_deleted_sum: 0,
    totals_by_language_feature: [
      {
        language: "typescript",
        code_generation_activity_count: 80,
        code_acceptance_activity_count: 30,
        loc_suggested_to_add_sum: 80,
        loc_suggested_to_delete_sum: 0,
        loc_added_sum: 30,
        loc_deleted_sum: 0,
      },
    ],
    totals_by_ide: [{ ide: "vscode" }],
  },
  {
    user_id: 2,
    user_login: "user-2",
    day: "2024-07-22",
    used_chat: false,
    user_initiated_interaction_count: 0,
    code_generation_activity_count: 0,
    code_acceptance_activity_count: 0,
    loc_suggested_to_add_sum: 0,
    loc_suggested_to_delete_sum: 0,
    loc_added_sum: 0,
    loc_deleted_sum: 0,
    totals_by_language_feature: [],
    totals_by_ide: [],
  },
];