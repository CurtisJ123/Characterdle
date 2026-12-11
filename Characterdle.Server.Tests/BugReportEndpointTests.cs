using System.Net;
using System.Net.Http.Json;
using Characterdle.Server.Features.Announcements;
using Characterdle.Server.Features.BugReports;
using Xunit;

namespace Characterdle.Server.Tests;

public sealed partial class AnnouncementEndpointTests
{
    private readonly BugReportStore reports = new();

    [Theory]
    [InlineData(null, "hotd:rhaenyra-targaryen", "/images/prequels/hotd/rhaenyra-targaryen.webp")]
    [InlineData("", "akotsk:duncan-the-tall", "/images/prequels/akotsk/duncan-the-tall.webp")]
    [InlineData("/custom.webp", "hotd:rhaenyra-targaryen", "/custom.webp")]
    [InlineData(null, null, null)]
    public void ReportCharacterResolvesCatalogPortrait(string? storedUrl, string? key, string? expected)
    {
        Assert.Equal(expected, ReportCharacter.FromCatalog(7, "Character", [], storedUrl, key).PortraitUrl);
    }

    [Fact]
    public async Task ReportsArePrivateAndUseTheSignedInReporter()
    {
        var input = new SubmitBugReport("character", "Incorrect debut season.", 7);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/bug-reports", input)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/bug-reports/characters")).StatusCode);
        foreach (var token in new[] { null, "player" })
        {
            SignIn(token);
            var expected = token is null ? HttpStatusCode.Unauthorized : HttpStatusCode.Forbidden;
            Assert.Equal(expected, (await client.GetAsync("/api/admin/bug-reports")).StatusCode);
            Assert.Equal(expected, (await client.GetAsync("/api/admin/bug-reports/latest")).StatusCode);
            Assert.Equal(expected, (await client.PutAsJsonAsync($"/api/admin/bug-reports/{reports.Id}/solved", new { solved = true })).StatusCode);
        }
        Assert.False(reports.Solved);
        var choices = await client.GetFromJsonAsync<ReportCharacter[]>("/api/bug-reports/characters");
        Assert.Equal("/images/test.webp", Assert.Single(choices!).PortraitUrl);
        Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync($"/api/bug-reports?reporter={AdminId}", input)).StatusCode);
        Assert.Equal(PlayerId, reports.Reporter);
        SignIn("admin");
        var latest = await client.GetFromJsonAsync<Dictionary<string, Guid>>("/api/admin/bug-reports/latest");
        Assert.Equal(reports.Id, latest!["id"]);
        var path = $"/api/admin/bug-reports/{reports.Id}/solved";
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PutAsJsonAsync(path, new { })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PutAsJsonAsync($"/api/admin/bug-reports/{Guid.NewGuid()}/solved", new { solved = true })).StatusCode);
        foreach (var solved in new[] { true, false })
        {
            Assert.Equal(HttpStatusCode.NoContent, (await client.PutAsJsonAsync(path, new { solved })).StatusCode);
            var page = await client.GetFromJsonAsync<AnnouncementPage<BugReport>>("/api/admin/bug-reports?page=1");
            Assert.Equal(solved, Assert.Single(page!.Items).Solved);
        }
    }

    [Theory]
    [InlineData("character", null, "Missing character")]
    [InlineData("character", 1234L, "No such character")]
    [InlineData("quote", 7L, "Unexpected character")]
    [InlineData("site", null, "   ")]
    [InlineData("unknown", null, "Oops")]
    public async Task InvalidReportsAreNotSaved(string kind, long? id, string details)
    {
        SignIn("player");
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/bug-reports",
            new SubmitBugReport(kind, details, id))).StatusCode);
        Assert.Null(reports.Reporter);
    }

    private sealed class BugReportStore : IBugReportRepository
    {
        public Guid? Reporter;
        public readonly Guid Id = Guid.NewGuid();
        public bool Solved;
        public Task<IReadOnlyList<ReportCharacter>> CharactersAsync(CancellationToken ct) =>
            Task.FromResult<IReadOnlyList<ReportCharacter>>([new(7, "Test", [], "/images/test.webp")]);
        public Task<bool> SubmitAsync(Guid reporter, SubmitBugReport report, CancellationToken ct)
        {
            if (report.CharacterId is not (null or 7)) return Task.FromResult(false);
            Reporter = reporter;
            return Task.FromResult(true);
        }
        public Task<Guid?> LatestIdAsync(CancellationToken ct) => Task.FromResult<Guid?>(Reporter.HasValue ? Id : null);
        public Task<AnnouncementPage<BugReport>> ListAsync(int page, CancellationToken ct) =>
            Task.FromResult(new AnnouncementPage<BugReport>(Reporter.HasValue ?
                [new(Id, "character", "Incorrect debut season.", "Player", "Test", DateTimeOffset.UnixEpoch, Solved)] : [], page, false));
        public Task<bool> SetSolvedAsync(Guid id, bool solved, CancellationToken ct)
        {
            if (id != Id || !Reporter.HasValue) return Task.FromResult(false);
            Solved = solved;
            return Task.FromResult(true);
        }
    }
}
