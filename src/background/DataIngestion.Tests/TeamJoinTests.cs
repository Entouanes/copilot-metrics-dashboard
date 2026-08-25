using Microsoft.CopilotDashboard.DataIngestion.Functions;
using Microsoft.CopilotDashboard.DataIngestion.Models;
using Xunit;

namespace DataIngestion.Tests;

public class TeamJoinTests
{
    private static UserDailyMetrics MakeUser(long userId, DateOnly day) => new()
    {
        UserId = userId,
        UserLogin = $"user-{userId}",
        Day = day,
        OrganizationId = "contoso"
    };

    private static UserTeamRecord MakeTeamRow(long userId, DateOnly day, long teamId, string slug) => new()
    {
        UserId = userId,
        UserLogin = $"user-{userId}",
        Day = day,
        OrganizationId = "contoso",
        TeamId = teamId,
        Slug = slug
    };

    [Fact]
    public void TagUsersWithTeams_StampsMatchingSlugsForSameDay()
    {
        var day = new DateOnly(2026, 5, 7);
        var users = new List<UserDailyMetrics> { MakeUser(1, day), MakeUser(2, day) };
        var userTeams = new List<UserTeamRecord>
        {
            MakeTeamRow(1, day, 100, "platform-engineering"),
            MakeTeamRow(1, day, 101, "developer-experience"),
            MakeTeamRow(2, day, 100, "platform-engineering"),
        };

        CopilotReportsIngestion.TagUsersWithTeams(users, userTeams);

        Assert.Equal(new[] { "platform-engineering", "developer-experience" }, users[0].Teams);
        Assert.Equal(new[] { "platform-engineering" }, users[1].Teams);
    }

    [Fact]
    public void TagUsersWithTeams_DoesNotCrossDayBoundaries()
    {
        var day1 = new DateOnly(2026, 5, 7);
        var day2 = new DateOnly(2026, 5, 8);
        var users = new List<UserDailyMetrics> { MakeUser(1, day2) };
        // Team membership recorded only for day1 - must NOT be applied to the day2 record,
        // since membership can change day to day (this is the "never join a 28-day per-user
        // report against a single day's team snapshot" gotcha from the migration spec).
        var userTeams = new List<UserTeamRecord> { MakeTeamRow(1, day1, 100, "platform-engineering") };

        CopilotReportsIngestion.TagUsersWithTeams(users, userTeams);

        Assert.Empty(users[0].Teams);
    }

    [Fact]
    public void TagUsersWithTeams_UserWithNoTeamRowsGetsEmptyList()
    {
        var day = new DateOnly(2026, 5, 7);
        var users = new List<UserDailyMetrics> { MakeUser(1, day) };
        var userTeams = new List<UserTeamRecord>();

        CopilotReportsIngestion.TagUsersWithTeams(users, userTeams);

        Assert.Empty(users[0].Teams);
    }

    [Fact]
    public void TagUsersWithTeams_DeduplicatesRepeatedSlugRows()
    {
        var day = new DateOnly(2026, 5, 7);
        var users = new List<UserDailyMetrics> { MakeUser(1, day) };
        var userTeams = new List<UserTeamRecord>
        {
            MakeTeamRow(1, day, 100, "platform-engineering"),
            MakeTeamRow(1, day, 100, "platform-engineering"),
        };

        CopilotReportsIngestion.TagUsersWithTeams(users, userTeams);

        Assert.Single(users[0].Teams);
    }
}
