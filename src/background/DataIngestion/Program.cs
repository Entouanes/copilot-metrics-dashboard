using System.Net.Http.Headers;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.CopilotDashboard.DataIngestion.Services;

var host = new HostBuilder()
    .ConfigureFunctionsWebApplication()
    .ConfigureServices((ctx, services) =>
    {
        services.Configure<GithubMetricsApiOptions>(ctx.Configuration.GetSection("GITHUB_METRICS"));
        services.AddHttpClient<GitHubCopilotReportsClient>(ConfigureClient);
        services.AddHttpClient<GitHubCopilotSeatsClient>(ConfigureClient);
        // Signed report download links are pre-signed URLs, not GitHub API endpoints - they
        // must NOT receive the GitHub PAT/Accept/API-version headers configured below.
        services.AddHttpClient("GitHubCopilotReportDownload");
    })
    .Build();

host.Run();

void ConfigureClient(HttpClient httpClient)
{
    // 2026-03-10 is the API version required for the Gen-3 Copilot metrics report-download
    // endpoints this ingestion pipeline now uses.
    var apiVersion = Environment.GetEnvironmentVariable("GITHUB_API_VERSION") ?? "2026-03-10";
    var token = Environment.GetEnvironmentVariable("GITHUB_TOKEN");
    var gitHubApiBaseUrl = Environment.GetEnvironmentVariable("GITHUB_API_BASEURL") ?? "https://api.github.com/";

    httpClient.BaseAddress = new Uri(gitHubApiBaseUrl);
    httpClient.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/vnd.github+json"));
    httpClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
    httpClient.DefaultRequestHeaders.Add("X-GitHub-Api-Version", apiVersion);
    httpClient.DefaultRequestHeaders.Add("User-Agent", "GitHubCopilotDataIngestion");
}