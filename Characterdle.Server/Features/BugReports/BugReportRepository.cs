using Characterdle.Server.Features.Announcements;
using Characterdle.Server.Features.UniverseGames;
using Npgsql;
using NpgsqlTypes;

namespace Characterdle.Server.Features.BugReports;

public record SubmitBugReport(string Kind, string Details, long? CharacterId);
public record ReportCharacter(long Id, string DisplayName, string[] Aliases, string? PortraitUrl)
{
    internal static ReportCharacter FromCatalog(long id, string name, string[] aliases, string? storedUrl, string? catalogKey) =>
        new(id, name, aliases, PrequelPortraits.Resolve(storedUrl, catalogKey));
}
public record BugReport(Guid Id, string Kind, string Details, string Reporter, string? Character, DateTimeOffset CreatedAt, bool Solved, long? CharacterId = null);
public record SetReportSolved(bool? Solved);
public interface IBugReportRepository
{
    Task<IReadOnlyList<ReportCharacter>> CharactersAsync(CancellationToken ct);
    Task<bool> SubmitAsync(Guid reporter, SubmitBugReport report, CancellationToken ct);
    Task<Guid?> LatestIdAsync(CancellationToken ct);
    Task<AnnouncementPage<BugReport>> ListAsync(int page, CancellationToken ct);
    Task<bool> SetSolvedAsync(Guid id, bool solved, CancellationToken ct);
}

public sealed class BugReportRepository(NpgsqlDataSource db) : IBugReportRepository
{
    public async Task<IReadOnlyList<ReportCharacter>> CharactersAsync(CancellationToken ct)
    {
        await using var cmd = db.CreateCommand($"""
            select c.id, c.display_name, c.aliases, c.portrait_url, {PrequelPortraits.GotKeyProjection("c")}
            from public."GOTCharacters" as c
            order by c.display_name, c.id
            """);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        var rows = new List<ReportCharacter>();
        while (await reader.ReadAsync(ct))
            rows.Add(ReportCharacter.FromCatalog(reader.GetInt64(0), reader.GetString(1), reader.IsDBNull(2) ? [] : reader.GetFieldValue<string[]>(2),
                reader.IsDBNull(3) ? null : reader.GetString(3), reader.IsDBNull(4) ? null : reader.GetString(4)));
        return rows;
    }

    public async Task<bool> SubmitAsync(Guid reporter, SubmitBugReport report, CancellationToken ct)
    {
        await using var cmd = db.CreateCommand("""
            insert into public."BugReports"(reporter_id, kind, details, character_id)
            select @reporter, @kind, @details, @character
            where @character is null or exists (select 1 from public."GOTCharacters" where id = @character)
            """);
        cmd.Parameters.AddWithValue("reporter", reporter);
        cmd.Parameters.AddWithValue("kind", report.Kind);
        cmd.Parameters.AddWithValue("details", report.Details.Trim());
        cmd.Parameters.AddWithValue("character", NpgsqlDbType.Bigint, (object?)report.CharacterId ?? DBNull.Value);
        return await cmd.ExecuteNonQueryAsync(ct) == 1;
    }

    public async Task<Guid?> LatestIdAsync(CancellationToken ct)
    {
        await using var cmd = db.CreateCommand("""select id from public."BugReports" order by created_at desc, id desc limit 1""");
        return (Guid?)await cmd.ExecuteScalarAsync(ct);
    }

    public async Task<bool> SetSolvedAsync(Guid id, bool solved, CancellationToken ct)
    {
        await using var cmd = db.CreateCommand("""update public."BugReports" set solved = @solved where id = @id""");
        cmd.Parameters.AddWithValue("id", id);
        cmd.Parameters.AddWithValue("solved", solved);
        return await cmd.ExecuteNonQueryAsync(ct) == 1;
    }

    public async Task<AnnouncementPage<BugReport>> ListAsync(int page, CancellationToken ct)
    {
        await using var cmd = db.CreateCommand("""
            select b.id, b.kind, b.details, coalesce(p.display_name, 'Unknown player'), c.display_name, b.created_at, b.solved, c.id
            from public."BugReports" b
            left join public."PlayerProfiles" p on p.user_id = b.reporter_id
            left join public."GOTCharacters" c on c.id = b.character_id
            order by b.created_at desc, b.id desc offset @offset limit 21
            """);
        cmd.Parameters.AddWithValue("offset", (page - 1) * 20);
        var rows = new List<BugReport>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
            rows.Add(new(reader.GetGuid(0), reader.GetString(1), reader.GetString(2), reader.GetString(3),
                reader.IsDBNull(4) ? null : reader.GetString(4), reader.GetFieldValue<DateTimeOffset>(5), reader.GetBoolean(6),
                reader.IsDBNull(7) ? null : reader.GetInt64(7)));
        return new(rows.Take(20).ToArray(), page, rows.Count > 20);
    }
}
