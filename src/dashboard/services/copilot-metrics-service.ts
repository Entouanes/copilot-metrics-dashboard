import { unknownResponseError } from "@/features/common/response-error";
import {
  CopilotUsageOutput,
  UserDailyMetrics,
  UserTeamRecord,
} from "@/features/common/models";
import { ServerActionResponse } from "@/features/common/server-action-response";
import { SqlQuerySpec } from "@azure/cosmos";
import { format } from "date-fns";
import { cosmosClient, cosmosConfiguration } from "./cosmos-db-service";
import { ensureGitHubEnvConfig } from "./env-service";
import { stringIsNullOrEmpty, applyTimeFrameLabel } from "../utils/helpers";
import { sampleData } from "./sample-data";
import {
  ReportScope,
  enumerateDays,
  getUserTeamsDaily,
  getUsersDaily,
  getUsersRolling28Day,
} from "./github-copilot-reports-client";

export interface IFilter {
  startDate?: Date;
  endDate?: Date;
  enterprise: string;
  organization: string;
  team: string[];
}

// Direct-API (no Cosmos configured) fallback only supports bounded 1-day-at-a-time backfills;
// this guards against an unbounded number of GitHub API calls if a very wide date range is
// requested. The documented, primary architecture is Cosmos DB fed by the ingestion Azure
// Function, which has no such limit (it re-fetches the trailing 28 days every run and can be
// backfilled further via the `*-1-day` endpoints on its own schedule).
const MAX_DIRECT_API_DAYS = 90;

export const getCopilotMetrics = async (
  filter: IFilter
): Promise<ServerActionResponse<CopilotUsageOutput[]>> => {
  const env = ensureGitHubEnvConfig();
  const isCosmosConfig = cosmosConfiguration();

  if (env.status !== "OK") {
    return env;
  }

  const { enterprise, organization } = env.response;

  try {
    switch (process.env.GITHUB_API_SCOPE) {
      case "enterprise":
        if (stringIsNullOrEmpty(filter.enterprise)) {
          filter.enterprise = enterprise;
        }
        break;
      default:
        if (stringIsNullOrEmpty(filter.organization)) {
          filter.organization = organization;
        }
        break;
    }

    if (isCosmosConfig) {
      return getCopilotMetricsFromDatabase(filter);
    }

    return getCopilotMetricsFromApi(filter);
  } catch (e) {
    return unknownResponseError(e);
  }
};

/**
 * Joins per-user daily records with user-team membership rows for the same day (never across
 * days - team membership can change day to day), stamping matching team slugs onto each user
 * record's `teams` array. Mirrors `CopilotReportsIngestion.TagUsersWithTeams` in the .NET
 * ingestion pipeline.
 */
const tagUsersWithTeams = (
  users: UserDailyMetrics[],
  userTeams: UserTeamRecord[]
): UserDailyMetrics[] => {
  const teamsByUserAndDay = new Map<string, Set<string>>();
  userTeams.forEach((row) => {
    const key = `${row.user_id}|${row.day}`;
    const slugs = teamsByUserAndDay.get(key) || new Set<string>();
    slugs.add(row.slug);
    teamsByUserAndDay.set(key, slugs);
  });

  return users.map((user) => {
    const slugs = teamsByUserAndDay.get(`${user.user_id}|${user.day}`);
    return { ...user, teams: slugs ? Array.from(slugs) : [] };
  });
};

/**
 * Gen-3 direct-API fallback used only when Cosmos DB isn't configured. Fetches per-user daily
 * activity directly from GitHub's report-download endpoints (two-step envelope + NDJSON flow),
 * optionally joining in user-team membership when a team filter is supplied (there is no
 * pre-aggregated team-level report in Gen-3 - see `tagUsersWithTeams`).
 *
 * Behavior differs slightly from the legacy Gen-2 fallback: Gen-3 doesn't support an arbitrary
 * `since`/`until` range in one call, so when no explicit date range is given this uses the
 * `*-users-28-day/latest` report (matching the ingestion pipeline's default window); when a
 * date range is given, it fetches one day at a time (capped at `MAX_DIRECT_API_DAYS`).
 */
export const getCopilotMetricsFromApi = async (
  filter: IFilter
): Promise<ServerActionResponse<CopilotUsageOutput[]>> => {
  const env = ensureGitHubEnvConfig();

  if (env.status !== "OK") {
    return env;
  }

  const { token, version } = env.response;
  const scope: ReportScope = filter.enterprise ? "enterprise" : "organization";
  const entity = filter.enterprise || filter.organization;

  try {
    let users: UserDailyMetrics[];
    let days: string[];

    if (filter.startDate && filter.endDate) {
      days = enumerateDays(filter.startDate, filter.endDate).slice(
        -MAX_DIRECT_API_DAYS
      );
      const perDay = await Promise.all(
        days.map((day) =>
          getUsersDaily<UserDailyMetrics>(scope, entity, day, token, version)
        )
      );
      users = perDay.flat();
    } else {
      users = await getUsersRolling28Day<UserDailyMetrics>(
        scope,
        entity,
        token,
        version
      );
      days = Array.from(new Set(users.map((u) => u.day)));
    }

    if (filter.team && filter.team.length > 0) {
      const perDayTeams = await Promise.all(
        days.map((day) =>
          getUserTeamsDaily<UserTeamRecord>(scope, entity, day, token, version)
        )
      );
      const userTeams = perDayTeams.flat();
      users = tagUsersWithTeams(users, userTeams).filter((user) =>
        (user.teams || []).some((slug) => filter.team.includes(slug))
      );
    }

    const dataWithTimeFrame = applyTimeFrameLabel(users);
    return {
      status: "OK",
      response: dataWithTimeFrame,
    };
  } catch (e) {
    return unknownResponseError(e);
  }
};

export const getCopilotMetricsFromDatabase = async (
  filter: IFilter
): Promise<ServerActionResponse<CopilotUsageOutput[]>> => {
  const client = cosmosClient();
  const database = client.database("platform-engineering");
  const container = database.container("user_metrics_history");

  let start = "";
  let end = "";
  const maxItems = 365 * 2 * 2000; // ~2 years of data across up to ~2000 users/day
  const maximumDays = 31;

  if (filter.startDate && filter.endDate) {
    start = format(filter.startDate, "yyyy-MM-dd");
    end = format(filter.endDate, "yyyy-MM-dd");
  } else {
    // set the start date to today and the end date to 31 days ago
    const todayDate = new Date();
    const startDate = new Date(todayDate);
    startDate.setDate(todayDate.getDate() - maximumDays);

    start = format(startDate, "yyyy-MM-dd");
    end = format(todayDate, "yyyy-MM-dd");
  }

  let querySpec: SqlQuerySpec = {
    query: `SELECT * FROM c WHERE c.day >= @start AND c.day <= @end`,
    parameters: [
      { name: "@start", value: start },
      { name: "@end", value: end },
    ],
  };

  if (filter.enterprise) {
    querySpec.query += ` AND c.enterprise_id = @enterprise`;
    querySpec.parameters?.push({
      name: "@enterprise",
      value: filter.enterprise,
    });
  }

  if (filter.organization) {
    querySpec.query += ` AND c.organization_id = @organization`;
    querySpec.parameters?.push({
      name: "@organization",
      value: filter.organization,
    });
  }

  if (filter.team && filter.team.length > 0) {
    if (filter.team.length === 1) {
      querySpec.query += ` AND ARRAY_CONTAINS(c.teams, @team)`;
      querySpec.parameters?.push({ name: "@team", value: filter.team[0] });
    } else {
      const teamConditions = filter.team
        .map((_, index) => `ARRAY_CONTAINS(c.teams, @team${index})`)
        .join(" OR ");
      querySpec.query += ` AND (${teamConditions})`;
      filter.team.forEach((team, index) => {
        querySpec.parameters?.push({ name: `@team${index}`, value: team });
      });
    }
  }

  const { resources } = await container.items
    .query<UserDailyMetrics>(querySpec, {
      maxItemCount: maxItems,
    })
    .fetchAll();

  const dataWithTimeFrame = applyTimeFrameLabel(resources);
  return {
    status: "OK",
    response: dataWithTimeFrame,
  };
};

export const _getCopilotMetrics = (): Promise<CopilotUsageOutput[]> => {
  const promise = new Promise<CopilotUsageOutput[]>((resolve) => {
    setTimeout(() => {
      const weekly = applyTimeFrameLabel(sampleData);
      resolve(weekly);
    }, 1000);
  });

  return promise;
};
