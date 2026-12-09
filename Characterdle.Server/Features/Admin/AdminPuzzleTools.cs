using Npgsql;
using NpgsqlTypes;

namespace Characterdle.Server.Features.Admin;

public sealed record CatalogEvent(long Id, string Version, string Description, int Season, int Episode,
    long? CharacterId, string? Character, bool Enabled);
public sealed record EventCorrection(string? Version, string? Description, int Season, int Episode, long? CharacterId);
public sealed record PuzzleUse(long GameId, int Difficulty);
public sealed record PuzzleDay(DateOnly Date, long? GameId, long? CharacterId, string? Character, long? QuoteId, int[] Ladder);

public interface IAdminPuzzleTools
{
    Task<List<CatalogEvent>> EventsAsync(CancellationToken ct);
    Task<List<PuzzleUse>> UsesAsync(long id, CancellationToken ct);
    Task<long?> ReplaceAsync(long id, EventCorrection edit, CancellationToken ct);
    Task<List<PuzzleDay>> HealthAsync(CancellationToken ct);
}

public static class AdminPuzzleEndpoints
{
    public static void MapAdminPuzzleEndpoints(this RouteGroupBuilder admin)
    {
        admin.MapGet("/got/events", async (IAdminPuzzleTools tools, CancellationToken ct) => Results.Ok(await tools.EventsAsync(ct)));
        admin.MapGet("/got/events/{id:long}/puzzles", async (long id, IAdminPuzzleTools tools, CancellationToken ct) =>
            Results.Ok(await tools.UsesAsync(id, ct)));
        admin.MapPost("/got/events/{id:long}/corrections", async (long id, EventCorrection edit, IAdminPuzzleTools tools, CancellationToken ct) =>
        {
            if (id < 1 || !uint.TryParse(edit.Version, out _) || string.IsNullOrWhiteSpace(edit.Description)
                || edit.Description.Length > 1000 || edit.Description.Any(char.IsControl)
                || edit.Season is < 1 or > 8 || edit.Episode is < 1 or > 10 || edit.CharacterId is <= 0)
                return Results.Problem("Choose an episode and enter a description of up to 1,000 characters.", statusCode: 400);
            try
            {
                return await tools.ReplaceAsync(id, edit, ct) is long replacement ? Results.Ok(new { id = replacement })
                    : Results.Problem("No correction saved. The event is unchanged, retired, or has been edited. Refresh the catalog.", statusCode: 409);
            }
            catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.ForeignKeyViolation)
            {
                return Results.Problem("That episode or portrait character no longer exists.", statusCode: 400);
            }
        });
        admin.MapGet("/got/puzzle-health", async (IAdminPuzzleTools tools, CancellationToken ct) => Results.Ok(await tools.HealthAsync(ct)));
    }
}

public sealed class AdminPuzzleTools(NpgsqlDataSource db) : IAdminPuzzleTools
{
    public async Task<List<CatalogEvent>> EventsAsync(CancellationToken ct)
    {
        await using var cmd = db.CreateCommand("""
            select e.id, e.xmin::text, e.event_desc, e.season_number, e.episode_number, e.character_id, c.display_name, e.is_enabled
            from public."GOTEvents" e left join public."GOTCharacters" c on c.id = e.character_id
            order by e.season_number, e.episode_number, e.id
            """);
        var rows = new List<CatalogEvent>();
        await using var r = await cmd.ExecuteReaderAsync(ct);
        while (await r.ReadAsync(ct)) rows.Add(new(r.GetInt64(0), r.GetString(1), r.GetString(2), r.GetInt32(3), r.GetInt32(4),
            r.IsDBNull(5) ? null : r.GetInt64(5), r.IsDBNull(6) ? null : r.GetString(6), r.GetBoolean(7)));
        return rows;
    }

    public async Task<List<PuzzleUse>> UsesAsync(long id, CancellationToken ct)
    {
        await using var cmd = db.CreateCommand("""
            select game_id, difficulty::int from public."GOTEpisodeLadderGames"
            where @id = any(answer_event_ids) order by game_id desc, difficulty
            """);
        cmd.Parameters.AddWithValue("id", id);
        var rows = new List<PuzzleUse>();
        await using var r = await cmd.ExecuteReaderAsync(ct);
        while (await r.ReadAsync(ct)) rows.Add(new(r.GetInt64(0), r.GetInt32(1)));
        return rows;
    }

    internal const string ReplaceSql = """
        with retired as (
          update public."GOTEvents" set is_enabled = false where id = @id and is_enabled and xmin::text = @version
            and (event_desc, season_number, episode_number, character_id) is distinct from (@description, @season, @episode, @character)
          returning event_minute, event_second, storyline
        )
        insert into public."GOTEvents" (event_desc, season_number, episode_number, character_id, event_minute, event_second, storyline)
        select @description, @season, @episode, @character, event_minute, event_second, storyline from retired returning id
        """;

    public async Task<long?> ReplaceAsync(long id, EventCorrection edit, CancellationToken ct)
    {
        // One statement: a failed insert rolls back retirement. Published puzzles keep their original event ID.
        await using var cmd = db.CreateCommand(ReplaceSql);
        cmd.Parameters.AddWithValue("id", id);
        cmd.Parameters.AddWithValue("version", edit.Version!);
        cmd.Parameters.AddWithValue("description", edit.Description!.Trim());
        cmd.Parameters.AddWithValue("season", edit.Season);
        cmd.Parameters.AddWithValue("episode", edit.Episode);
        cmd.Parameters.AddWithValue("character", NpgsqlDbType.Bigint, (object?)edit.CharacterId ?? DBNull.Value);
        return (long?)await cmd.ExecuteScalarAsync(ct);
    }

    internal const string HealthSql = """
        with days as (
          select (now() at time zone 'America/New_York')::date - n as day from generate_series(0, 6) as n
        )
        select days.day, g.id::bigint, c.id::bigint, c.display_name,
            case when c.id is not null and speaker.id is not null then q.id::bigint end,
            array(select difficulty::int from public."GOTEpisodeLadderGames" where game_id = g.id order by difficulty)
        from days left join public."GOTGames" g
          on g.datetime >= (days.day::timestamp at time zone 'America/New_York')
          and g.datetime < ((days.day + 1)::timestamp at time zone 'America/New_York') and g.datetime <= now()
        left join public."GOTCharacters" c on c.id = g.character_id
        left join public."GOTQuotes" q on q.id = g.quote_id
        left join public."GOTCharacters" speaker on speaker.id = q.character_id
        order by days.day desc, g.id desc
        """;

    public async Task<List<PuzzleDay>> HealthAsync(CancellationToken ct)
    {
        await using var cmd = db.CreateCommand(HealthSql);
        var days = new List<PuzzleDay>();
        await using var r = await cmd.ExecuteReaderAsync(ct);
        while (await r.ReadAsync(ct)) days.Add(new(r.GetFieldValue<DateOnly>(0), r.IsDBNull(1) ? null : r.GetInt64(1),
            r.IsDBNull(2) ? null : r.GetInt64(2), r.IsDBNull(3) ? null : r.GetString(3), r.IsDBNull(4) ? null : r.GetInt64(4),
            r.GetFieldValue<int[]>(5)));
        return days;
    }
}
