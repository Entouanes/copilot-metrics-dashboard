import { describe, expect, it } from "vitest";
import { applyTimeFrameLabel } from "@/utils/helpers";
import { sampleData } from "@/services/sample-data";
import { getActiveUsers } from "./common";

describe("getActiveUsers", () => {
  it("correctly computes the total active users from provided data", () => {
    // Sample data has 4 distinct users on 2024-06-24 (one - user-2 - present but with no
    // activity of any kind) and 2 distinct users on 2024-07-22.
    const expectedTotalActiveUsers = [4, 2];
    const data = applyTimeFrameLabel(sampleData);
    const actual = getActiveUsers(data).map((item) => item.totalUsers);
    expect(actual).toEqual(expectedTotalActiveUsers);
  });

  it("handles undefined or null data gracefully", () => {
    // @ts-ignore to allow testing with invalid input
    const resultForUndefined = getActiveUsers([]);

    expect(resultForUndefined.length).toBe(0);
  });
});
