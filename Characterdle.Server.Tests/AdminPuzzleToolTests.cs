using System.Net;
using System.Net.Http.Json;
using Characterdle.Server.Features.Admin;
using Characterdle.Server.Features.Announcements;
using Xunit;

namespace Characterdle.Server.Tests;

public sealed partial class AnnouncementEndpointTests
{
    [Fact]
    public async Task GameCommentCanBeHiddenAndRestoredWithoutTargetingAnUpdate()
    {
        SignIn("admin");
        async Task<AdminComment> First() => (await client.GetFromJsonAsync<AnnouncementPage<AdminComment>>("/api/admin/comments"))!.Items[0];
        var id = (await First()).Id;
        foreach (var hidden in new[] { true, false })
        {
            Assert.Equal(HttpStatusCode.NoContent, (await client.PutAsJsonAsync($"/api/admin/comments/game/{id}", new { hidden })).StatusCode);
            Assert.Equal(hidden, (await First()).IsHidden);
        }
        Assert.Equal(HttpStatusCode.NotFound, (await client.PutAsJsonAsync($"/api/admin/comments/game/{Guid.NewGuid()}", new { hidden = true })).StatusCode);
    }

    [Fact]
    public async Task EventCorrectionsValidateInputAndRejectStaleVersions()
    {
        SignIn("admin");
        const string url = "/api/admin/got/events/1/corrections";
        var edit = new EventCorrection("123", "Corrected event", 3, 10, null);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(url, edit with { Description = " " })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(url, edit with { Episode = 0 })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync(url, edit with { Version = "99" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync(url, edit)).StatusCode);
        Assert.Single((await client.GetFromJsonAsync<List<PuzzleUse>>("/api/admin/got/events/1/puzzles"))!);
    }

    private sealed class PuzzleToolStore : IAdminPuzzleTools
    {
        public Task<List<CatalogEvent>> EventsAsync(CancellationToken ct) => Task.FromResult(new List<CatalogEvent>());
        public Task<List<PuzzleUse>> UsesAsync(long id, CancellationToken ct) => Task.FromResult(new List<PuzzleUse> { new(7, 4) });
        public Task<long?> ReplaceAsync(long id, EventCorrection edit, CancellationToken ct) => Task.FromResult<long?>(edit.Version == "123" ? 2 : null);
        public Task<List<PuzzleDay>> HealthAsync(CancellationToken ct) => Task.FromResult(new List<PuzzleDay>());
    }
}
