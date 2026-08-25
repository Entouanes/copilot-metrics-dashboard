import { describe, expect, it } from "vitest";
import { applyTimeFrameLabel } from "@/utils/helpers";
import { sampleData } from "@/services/sample-data";
import { computeChatAcceptanceAverage, totalChatsAndAcceptances } from "./common";
import { UserDailyMetrics } from "@/features/common/models";

describe("chat metrics derivation from totals_by_feature", () => {
  it("sums chat interactions and accepted actions from totals_by_feature entries", () => {
    // sampleData's 2024-06-24 has two chat-engaged users:
    // - user-1: totals_by_feature entry (chat_panel_ask_mode) with 10 interactions / 6 accepted actions
    // - user-3: totals_by_feature entry (chat_inline) with 3 interactions / 2 accepted actions
    // => total_chats = 13, total_chat_insertion_events = 8, total_chat_copy_events = 0 (Gen-3 does
    // not split insert vs. copy - see helpers.ts doc comment).
    // 2024-07-22 has no totals_by_feature chat entries, so all three fields are 0 that day.
    const results = totalChatsAndAcceptances(applyTimeFrameLabel(sampleData));

    expect(results).toEqual([
      {
        totalChats: 13,
        totalChatInsertionEvents: 8,
        totalChatCopyEvents: 0,
        timeFrameDisplay: "Jun 24",
      },
      {
        totalChats: 0,
        totalChatInsertionEvents: 0,
        totalChatCopyEvents: 0,
        timeFrameDisplay: "Jul 22",
      },
    ]);
  });

  it("computes a non-zero chat acceptance rate from the derived totals", () => {
    const results = computeChatAcceptanceAverage(applyTimeFrameLabel(sampleData));

    expect(results).toEqual([
      { acceptanceChatRate: 61.54, timeFrameDisplay: "Jun 24" }, // (6 + 2) / (10 + 3) * 100
      { acceptanceChatRate: 0, timeFrameDisplay: "Jul 22" },
    ]);
  });

  it("ignores non-chat feature entries (e.g. code_completion) when deriving chat totals", () => {
    const user: UserDailyMetrics = {
      user_id: 42,
      user_login: "mixed-feature-user",
      day: "2024-09-01",
      used_chat: true,
      user_initiated_interaction_count: 5,
      code_generation_activity_count: 20,
      code_acceptance_activity_count: 20,
      loc_suggested_to_add_sum: 0,
      loc_suggested_to_delete_sum: 0,
      loc_added_sum: 0,
      loc_deleted_sum: 0,
      totals_by_language_feature: [],
      totals_by_ide: [],
      totals_by_feature: [
        {
          feature: "code_completion",
          code_generation_activity_count: 20,
          code_acceptance_activity_count: 20,
        },
        {
          feature: "chat_panel_agent_mode",
          user_initiated_interaction_count: 5,
          code_acceptance_activity_count: 4,
        },
      ],
    };

    const results = totalChatsAndAcceptances(applyTimeFrameLabel([user]));

    expect(results).toEqual([
      {
        totalChats: 5,
        totalChatInsertionEvents: 4,
        totalChatCopyEvents: 0,
        timeFrameDisplay: "Aug 26",
      },
    ]);
  });
});
