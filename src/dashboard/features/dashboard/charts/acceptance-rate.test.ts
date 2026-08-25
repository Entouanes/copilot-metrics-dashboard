import { describe, expect, it } from "vitest";
import { applyTimeFrameLabel } from "@/utils/helpers";
import { sampleData } from "@/services/sample-data";
import { computeAcceptanceAverage } from "./common";
import { UserDailyMetrics } from "@/features/common/models";

describe("computeAcceptanceAverage", () => {
  it("correctly computes the acceptance average for provided data", () => {
    const expectedResults = [
      {
        acceptanceRate: 80.0, // (80 + 40) / (100 + 50) * 100, on 2024-06-24
        acceptanceLinesRate: 80.0,
        timeFrameDisplay: "Jun 24",
      },
      {
        acceptanceRate: 37.5, // 30 / 80 * 100, on 2024-07-22
        acceptanceLinesRate: 37.5,
        timeFrameDisplay: "Jul 22",
      },
    ];

    const results = computeAcceptanceAverage(applyTimeFrameLabel(sampleData));
    expect(results).toEqual(expectedResults);
  });

  it("handles empty input data gracefully", () => {
    const results = computeAcceptanceAverage([]);
    expect(results).toEqual([]);
  });

  it("handles data with zero suggested lines", () => {
    const noActivityUser: UserDailyMetrics = {
      user_id: 99,
      user_login: "no-activity-user",
      day: "2024-08-01",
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
    };
    const expectedResults = [
      {
        acceptanceRate: 0, // No lines suggested, so acceptance rate should be 0
        acceptanceLinesRate: 0,
        timeFrameDisplay: "Jul 29",
      },
    ];

    const results = computeAcceptanceAverage(
      applyTimeFrameLabel([noActivityUser])
    );
    expect(results).toEqual(expectedResults);
  });
});
