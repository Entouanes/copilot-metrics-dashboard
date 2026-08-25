# GitHub Copilot Metrics - Dashboard

- [GitHub Copilot Metrics - Dashboard](#github-copilot-metrics---dashboard)
- [Introduction](#introduction)
  - [Dashboard](#dashboard)
    - [Features](#features)
    - [Getting Started Locally](#getting-started-locally)
      - [Environment Variables](#environment-variables)
      - [Install \& Run](#install--run)
  - [Seats](#seats)
- [Deploy to Azure](#deploy-to-azure)
      - [Prerequisites](#prerequisites)
- [Gen-3 migration notes](#gen-3-migration-notes)
  - [What changed](#what-changed)
  - [Required GitHub token scopes](#required-github-token-scopes)
  - [Required enterprise policy](#required-enterprise-policy)
  - [Known capability gaps](#known-capability-gaps)
  - [Preview-status API dependencies](#preview-status-api-dependencies)
- [Contributing](#contributing)
- [Trademarks](#trademarks)

# Introduction

The GitHub Copilot Metrics Dashboard is a solution accelerator designed to visualize metrics from GitHub Copilot using the [GitHub Copilot Metrics API](https://docs.github.com/en/enterprise-cloud@latest/rest/copilot/copilot-metrics) and [GitHub Copilot User Management API](https://docs.github.com/en/enterprise-cloud@latest/rest/copilot/copilot-user-management?apiVersion=2022-11-28).

> [!IMPORTANT]
> **Gen-3 metrics API migration.** GitHub's original "Gen-2" Copilot Metrics API
> (`/copilot/metrics`, `/team/{team}/copilot/metrics`) is scheduled for retirement on
> **April 2, 2026**. This project has been migrated to the current **Gen-3 report-download API**
> (`/copilot/metrics/reports/...`, API version `2026-03-10`). See
> [Gen-3 migration notes](#gen-3-migration-notes) below for what changed, required token scopes,
> the enterprise policy prerequisite, and known capability gaps.


## Dashboard

![GitHub Copilot Metrics - Dashboard](/docs/dashboard_2025.png "GitHub Copilot Metrics - Dashboard")

### Features

The dashboard showcases a range of features:

**Filters:**
Ability to filter metrics by date range, languages, code editors, teams and visualise data by time frame (daily, weekly, monthly).

**Acceptance Average:** Percentage of suggestions accepted by users for given date range and group by time range (daily, weekly, monthly).

**Active Users:** Number of active users for the last cycle.

**Adoption Rate:** Number of active users who are using GitHub Copilot in relation to the total number of licensed users.

**Seat Information:** Number of active, inactive, and total users.

**Language:** Breakdown of languages which can be used to filter the data.

**Code Editors:** Breakdown of code editors which can be used to filter the data.

**Teams Filter:** Interactive filter available in the dashboard UI that allows you to analyze Copilot usage and adoption patterns by specific GitHub teams. This feature dynamically loads team data and provides team-level insights for more granular analysis of Copilot effectiveness across different organizational units.

### Getting Started Locally

To run the dashboard on your local machine, head to the **dashboard** folder under **src**:
```
📦copilot-metrics-dashboard
 ┣ 📂.github
 ┣ 📂docs
 ┣ 📂infra
 ┣ 📂src
 ┃ ┣  📂dashboard
 ┃ ┗ ...
 ┗ ...

```
#### Environment Variables

You will be required to enter the following information in an **.env** file:

```
- GitHub Enterprise name
- GitHub Organization name
- GitHub Token
- GitHub API Scope
```

You can use the **.env.example** file as a reference. GitHub API Scope defines the GITHUB_API_SCOPE environment variable and can be set to either "enterprise" or "organization". It is used to define at which level the GitHub APIs will gather data. If not specified, the default value is "organization".

> See [Gen-3 migration notes](#gen-3-migration-notes) for the token scopes `GITHUB_TOKEN` needs
> and the `GITHUB_API_VERSION` value (`2026-03-10`) required by the current metrics API.


#### Install & Run

Open the terminal while in the **dashboard** directory and do the following:

First, install packages using:
```bash
npm install
# or
yarn install
# or
pnpm install
# or
bun install
```
Then, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Seats

Seats feature shows the list of user having a Copilot licence assigned.
This feature is can be enabled or disabled by setting the `ENABLE_SEATS_FEATURE` environment variable to `true` or `false` respectively (default value is `true`).

> Assigned seats ingestion is enabled by default, is possbile to disable by setting the `ENABLE_SEATS_INGESTION` environment variable to `false`

# Deploy to Azure

The solution accelerator is a web application that uses Azure App Service, Azure Functions, Azure Cosmos DB, Azure Storage and Azure Key Vault. The deployment template will automatically populate the required environment variables in Azure Key Vault and configure the application settings in Azure App Service and Azure Functions.
![GitHub Copilot Metrics - Architecture ](/docs/CopilotDashboard.png "GitHub Copilot Metrics - Architecture")

The following steps will automatically provision Azure resources and deploy the solution accelerator to Azure App Service and Azure Functions using the Azure Developer CLI.

> [!IMPORTANT]
> 🚨🚨🚨 You must setup [authentication](https://learn.microsoft.com/en-us/azure/app-service/overview-authentication-authorization) using the built-in authentication and authorization capabilities of Azure App Service.

#### Prerequisites

You will be prompted to provide the following information:

```
- GitHub Enterprise name
- GitHub Organization name
- GitHub Token
- GitHub API Scope
```

> See [Gen-3 migration notes](#gen-3-migration-notes) for required token scopes (they differ by
> `GITHUB_API_SCOPE`) and the enterprise "Copilot usage metrics" policy prerequisite.

GitHub API Scope defines the GITHUB_API_SCOPE environment variable and can be set to either "enterprise" or "organization". It is used to define at which level the GitHub APIs will gather data. If not specified, the default value is "organization".

1. Download the [Azure Developer CLI](https://learn.microsoft.com/en-us/azure/developer/azure-developer-cli/overview)
2. If you have not cloned this repo, run `azd init -t microsoft/copilot-metrics-dashboard`. If you have cloned this repo, just run 'azd init' from the repo root directory.
3. Run `azd up` to provision and deploy the application

```pwsh
azd init -t microsoft/copilot-metrics-dashboard
azd up

# if you are wanting to see logs run with debug flag
azd up --debug
```

# Gen-3 migration notes

GitHub's Copilot Metrics API has gone through several generations. The **Gen-2 API**
(`/orgs|enterprises/.../copilot/metrics`, `/team/{team}/copilot/metrics`) that this dashboard
originally used received a "closing-down" notice from GitHub and **sunsets on April 2, 2026**.
This project now uses the **Gen-3 report-download API** exclusively.

## What changed

- **Two-step, download-link based responses.** Every Gen-3 endpoint
  (`/copilot/metrics/reports/...`) returns a small envelope (`{ download_links, report_day }`)
  instead of the data itself. The actual records are newline-delimited JSON (NDJSON) at a
  short-lived signed URL that must be fetched immediately after the envelope call. The ingestion
  backend (`src/background/DataIngestion`) and the dashboard's no-Cosmos direct-API fallback
  (`src/dashboard/services/github-copilot-reports-client.ts`) both implement this two-step flow.
- **No more per-team metrics endpoint.** `/team/{team}/copilot/metrics` no longer exists in
  Gen-3. Team-level metrics are reconstructed by joining the daily `users` report with the daily
  `user-teams` report on `user_id` + `day`. The ingestion pipeline performs this join once at
  ingestion time and stamps a `teams` (slug) array onto each stored per-user record, which the
  dashboard's Teams filter and Cosmos queries (`ARRAY_CONTAINS(c.teams, @team)`) then use.
  Note the Teams filter dropdown may show a team **slug** rather than its friendly display name
  where the two differ, since Gen-3's `user-teams` report only carries slugs.
- **New Cosmos DB containers, old data preserved.** New containers `user_metrics_history` and
  `aggregated_metrics_history` (partition key `/day`) store the new report shapes. The original
  `metrics_history` / `seats_history` containers (partition key `/date`) are left untouched as
  read-only history — new ingestion runs no longer write to them. See
  [`infra/README.md`](infra/README.md) for the full schema.
- **`repos-1-day` (per-repository PR/coding-agent activity) is not yet implemented** — it isn't
  currently surfaced anywhere in the dashboard UI, so it was deliberately deferred rather than
  migrated speculatively. This is a documented follow-up, not a gap in existing functionality.
- The Seats/Billing API (`/copilot/billing/seats`) that powers the **Seats** feature and the team
  dropdown's source list is a **separate, unaffected API** and required no changes.

## Required GitHub token scopes

`GITHUB_TOKEN` needs different scopes depending on `GITHUB_API_SCOPE`:

| Scope          | Classic PAT scopes                                   | Fine-grained / role alternative                              |
| -------------- | ----------------------------------------------------- | -------------------------------------------------------------- |
| `organization` | `read:org`, `read:user`, `copilot`                    | Org owner, or "View Organization Copilot Metrics" role         |
| `enterprise`   | `read:enterprise` **or** `manage_billing:copilot`, plus `read:org`, `copilot` | Enterprise owner/billing manager, or "View Enterprise Copilot Metrics" role |

Set `GITHUB_API_VERSION=2026-03-10` (the new default in `.env.example` and the Bicep
`githubAPIVersion` parameter) so requests target the Gen-3 endpoints.

## Required enterprise policy

**This is an admin-side prerequisite, separate from the token scopes above** — a common source
of customer confusion, so it's called out explicitly here. The enterprise-wide **"Copilot usage
metrics" policy must be set to Enabled** (for the organization/enterprise, and for any
sub-organizations in scope) or the Gen-3 report endpoints return no data even with a
correctly-scoped token. Confirm this with your GitHub Enterprise admin before troubleshooting an
"empty dashboard" as a code/config issue.

## Known capability gaps

- **Chat metrics: derived, not dedicated.** Gen-3 does not have dedicated `total_chats` /
  `total_chat_insertion_events` / `total_chat_copy_events` counters like Gen-2 did. Instead, chat
  activity shows up as `feature` dimension values (`chat_inline`, `chat_panel_ask_mode`,
  `chat_panel_edit_mode`, `chat_panel_agent_mode`, `chat_panel_plan_mode`, `chat_panel_custom_mode`,
  `chat_panel_unknown_mode`) inside each user's `totals_by_feature` breakdown array. The dashboard
  derives `total_chats` by summing `user_initiated_interaction_count` and
  `total_chat_insertion_events` by summing `code_acceptance_activity_count` across those chat
  entries (see `applyTimeFrameLabel` in `src/dashboard/utils/helpers.ts`). **Validate field-for-field
  parity against production data before go-live** — the mapping is based on GitHub's documented
  field semantics, not a byte-for-byte comparison against real Gen-2 vs. Gen-3 output for the same
  tenant/day.
- **Chat insert-vs-copy split is gone.** Gen-2 tracked "inserted into editor" and "copied" chat
  acceptances as two separate counters. Gen-3's `code_acceptance_activity_count` is a single
  combined counter for "all built-in accept actions ... and use of the Copy button" — there is no
  field to split them back out. The dashboard reports the full combined count as
  `total_chat_insertion_events` and fixes `total_chat_copy_events` at `0`; the **Chat suggestions &
  acceptances** chart labels/description have been updated accordingly so this isn't presented as
  "zero copy events ever happened." This is a genuine, permanent granularity loss from the API, not
  a bug in the migration.
- **28-day rolling window vs. daily reports.** The dashboard aggregates a rolling window from
  daily reports; GitHub's own `totals_by_ai_adoption_phase` cohort figures are a per-day count, so
  expect minor reconciliation differences between the dashboard's distinct-user-across-window
  counts and any per-day cohort numbers you compare against directly from the API.
- **Recent-day dips are expected.** IDE telemetry finalizes within roughly 3 full UTC days, so
  the most recent 1-3 days of data may look artificially low right after ingestion and self-correct
  on subsequent runs — this is not a bug.
- **CLI metrics are separate.** `daily_active_cli_users` / `totals_by_cli` come from a distinct
  telemetry pipeline from IDE-based activity and are never merged into IDE active-user counts.
- **`Unknown` breakdown values** in language/feature/model dimensions are expected from older
  IDE/extension clients that send incomplete telemetry — not an ingestion bug.
- **Report history window.** Gen-3 reports are available starting from **October 10, 2025**, with
  up to **1 year** of historical data reachable via the `*-1-day?day=` endpoints. There is no way
  to backfill Gen-3 data further back than that regardless of how long Gen-2 data was retained.

## Preview-status API dependencies

Several Copilot-related GitHub REST endpoints are still marked **"public preview and subject to
change"** at the time of writing. This dashboard depends on:

- The **Copilot Seats/Billing API** (`/copilot/billing/seats`), used for the Seats feature and to
  source the team dropdown list.

Customers should be aware these preview endpoints could still change shape or behavior ahead of
general availability; this migration did not rework them beyond what already existed, per scope.



This project welcomes contributions and suggestions. Most contributions require you to agree to a
Contributor License Agreement (CLA) declaring that you have the right to, and actually do, grant us
the rights to use your contribution. For details, visit https://cla.opensource.microsoft.com.

When you submit a pull request, a CLA bot will automatically determine whether you need to provide
a CLA and decorate the PR appropriately (e.g., status check, comment). Simply follow the instructions
provided by the bot. You will only need to do this once across all repos using our CLA.

This project has adopted the [Microsoft Open Source Code of Conduct](https://opensource.microsoft.com/codeofconduct/).
For more information see the [Code of Conduct FAQ](https://opensource.microsoft.com/codeofconduct/faq/) or
contact [opencode@microsoft.com](mailto:opencode@microsoft.com) with any additional questions or comments.

# Trademarks

This project may contain trademarks or logos for projects, products, or services. Authorized use of Microsoft
trademarks or logos is subject to and must follow
[Microsoft&#39;s Trademark &amp; Brand Guidelines](https://www.microsoft.com/en-us/legal/intellectualproperty/trademarks/usage/general).
Use of Microsoft trademarks or logos in modified versions of this project must not cause confusion or imply Microsoft sponsorship.
Any use of third-party trademarks or logos are subject to those third-party's policies.
