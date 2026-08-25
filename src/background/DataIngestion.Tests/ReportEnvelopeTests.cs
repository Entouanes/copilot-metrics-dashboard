using System.Text.Json;
using Microsoft.CopilotDashboard.DataIngestion.Models;
using Xunit;

namespace DataIngestion.Tests;

public class ReportEnvelopeTests
{
    [Fact]
    public void Deserialize_OneDayEnvelope_HasReportDay()
    {
        var json = """
        {
          "download_links": ["https://example.com/copilot-users-report-1.ndjson"],
          "report_day": "2026-05-07"
        }
        """;

        var envelope = JsonSerializer.Deserialize<ReportEnvelope>(json);

        Assert.NotNull(envelope);
        Assert.Single(envelope!.DownloadLinks);
        Assert.Equal("2026-05-07", envelope.ReportDay);
        Assert.Null(envelope.ReportStartDay);
        Assert.Null(envelope.ReportEndDay);
    }

    [Fact]
    public void Deserialize_TwentyEightDayEnvelope_HasStartAndEndDay()
    {
        var json = """
        {
          "download_links": [
            "https://example.com/copilot-users-report-1.ndjson",
            "https://example.com/copilot-users-report-2.ndjson"
          ],
          "report_start_day": "2026-04-10",
          "report_end_day": "2026-05-07"
        }
        """;

        var envelope = JsonSerializer.Deserialize<ReportEnvelope>(json);

        Assert.NotNull(envelope);
        Assert.Equal(2, envelope!.DownloadLinks.Count);
        Assert.Null(envelope.ReportDay);
        Assert.Equal("2026-04-10", envelope.ReportStartDay);
        Assert.Equal("2026-05-07", envelope.ReportEndDay);
    }

    [Fact]
    public void Deserialize_UserDailyMetrics_PreservesUnknownFieldsAndKnownCounters()
    {
        var json = """
        {
          "user_id": 42,
          "user_login": "octocat",
          "day": "2026-05-07",
          "organization_id": "contoso",
          "used_chat": true,
          "used_copilot_code_review_passive": null,
          "code_generation_activity_count": 10,
          "totals_by_ide": [
            { "ide": "vscode", "code_generation_activity_count": 10 }
          ],
          "etl_id": "some-housekeeping-value",
          "day_partition": "2026-05-07"
        }
        """;

        var user = JsonSerializer.Deserialize<UserDailyMetrics>(json);

        Assert.NotNull(user);
        Assert.Equal(42, user!.UserId);
        Assert.Equal("octocat", user.UserLogin);
        Assert.Equal(new DateOnly(2026, 5, 7), user.Day);
        Assert.True(user.UsedChat);
        Assert.Null(user.UsedCopilotCodeReviewPassive);
        Assert.Equal(10, user.CodeGenerationActivityCount);
        Assert.Single(user.TotalsByIde);
        Assert.Equal("vscode", user.TotalsByIde[0].Ide);
        Assert.NotNull(user.Extra);
        Assert.True(user.Extra!.ContainsKey("etl_id"));
    }
}
