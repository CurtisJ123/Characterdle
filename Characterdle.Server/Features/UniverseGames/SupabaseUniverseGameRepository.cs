using System.Text.Json;
using Npgsql;

namespace Characterdle.Server.Features.UniverseGames;

public sealed class SupabaseUniverseGameRepository(NpgsqlDataSource dataSource) : IUniverseGameRepository
{
    public async Task<bool> IsGameAvailableAsync(UniverseDefinition universe, long gameId, string mode, CancellationToken cancellationToken)
    {
        await using var command = UniverseGameAvailabilityCommand.Create(universe, gameId, mode);
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        command.Connection = connection;
        return await command.ExecuteScalarAsync(cancellationToken) is true;
    }

    public async Task<IReadOnlyList<UniverseCharacterAvatarOptionResponse>> GetCharacterAvatarOptionsAsync(
        UniverseDefinition universe,
        CancellationToken cancellationToken)
    {
        await using var command = dataSource.CreateCommand(BuildAvatarOptionsQuery(universe));
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        var characters = new List<UniverseCharacterAvatarOptionResponse>();

        while (await reader.ReadAsync(cancellationToken))
        {
            var portrait = PrequelPortraits.Resolve(reader.IsDBNull(2) ? null : reader.GetString(2),
                reader.IsDBNull(3) ? null : reader.GetString(3));
            if (portrait is null) continue;
            characters.Add(new UniverseCharacterAvatarOptionResponse(
                reader.GetInt64(0),
                reader.GetString(1),
                portrait));
        }

        return characters;
    }

    internal static string BuildAvatarOptionsQuery(UniverseDefinition universe) =>
        $"""
        select characters.id, characters.display_name, characters.portrait_url,
               {PrequelPortraits.KeyProjection(universe, "characters")}
        from {universe.CharacterTableName} as characters
        order by characters.display_name, characters.id;
        """;

    public async Task<DateTime?> GetMostRecentGameDateTimeUtcAsync(
        UniverseDefinition universe,
        CancellationToken cancellationToken)
    {
        var sql =
            $"""
            select max(games.datetime)
            from {universe.GameTableName} as games;
            """;

        await using var command = dataSource.CreateCommand(sql);
        var result = await command.ExecuteScalarAsync(cancellationToken);

        return result is DBNull or null
            ? null
            : DateTime.SpecifyKind((DateTime)result, DateTimeKind.Utc);
    }

    public async Task<CurrentUniverseGameResponse?> GetCurrentGameAsync(
        UniverseDefinition universe,
        CancellationToken cancellationToken)
    {
        return await GetGameAsync(
            universe,
            "games.datetime <= now()",
            null,
            cancellationToken);
    }

    public async Task<CurrentUniverseGameResponse?> GetGameByIdAsync(
        UniverseDefinition universe,
        long gameId,
        CancellationToken cancellationToken)
    {
        return await GetGameAsync(
            universe,
            "games.id = @gameId and games.datetime <= now()",
            command => command.Parameters.AddWithValue("gameId", gameId),
            cancellationToken);
    }

    public async Task<CurrentUniverseGameResponse?> GetRandomGameAsync(
        UniverseDefinition universe,
        string mode,
        CancellationToken cancellationToken)
    {
        var normalizedMode = string.Equals(mode, "quote", StringComparison.OrdinalIgnoreCase)
            ? "quote"
            : "character";
        var characters = await LoadAllCharactersAsync(universe, null, cancellationToken);

        if (characters.Count == 0)
        {
            return null;
        }

        if (normalizedMode == "quote")
        {
            if (string.IsNullOrWhiteSpace(universe.QuoteTableName))
            {
                return null;
            }

            var quotePrompt = await LoadRandomQuotePromptAsync(universe, cancellationToken);

            if (quotePrompt is null)
            {
                return null;
            }

            var answerCharacter = characters.FirstOrDefault(character => character.Id == quotePrompt.CharacterId)
                ?? await LoadCharacterByIdAsync(universe, quotePrompt.CharacterId, cancellationToken);

            return answerCharacter is null
                ? null
                : BuildTemporaryGameResponse(
                    universe,
                    sourceId: quotePrompt.Id,
                    answerCharacter,
                    quotePrompt,
                    characters);
        }

        var randomCharacter = await LoadRandomCharacterAsync(universe, cancellationToken);

        return randomCharacter is null
            ? null
            : BuildTemporaryGameResponse(
                universe,
                sourceId: randomCharacter.Id,
                randomCharacter,
                quotePrompt: null,
                characters);
    }

    public async Task<bool> UpsertGamePlayAsync(
        UniverseDefinition universe,
        long gameId,
        string mode,
        string participantKey,
        int guessCount,
        int hintCount,
        string status,
        CancellationToken cancellationToken)
    {
        var sql =
            $"""
            insert into public."UniverseGamePlays" (
              universe_id,
              game_id,
              mode,
              participant_key,
              status,
              guess_count,
              hint_count,
              started_at,
              completed_at,
              updated_at
            )
            select
              @universeId,
              @gameId,
              @mode,
              @participantKey,
              @status,
              @guessCount,
              @hintCount,
              timezone('utc', now()),
              case when @status in ('won', 'lost') then timezone('utc', now()) else null end,
              timezone('utc', now())
            where exists (
              select 1
              from {universe.GameTableName} as games
              where games.id = @gameId
                and games.datetime <= now()
            )
            on conflict (universe_id, game_id, mode, participant_key) do update
            set
              status = case
                when excluded.status in ('won', 'lost') then excluded.status
                else public."UniverseGamePlays".status
              end,
              guess_count = case
                when excluded.status in ('won', 'lost') then excluded.guess_count
                else greatest(public."UniverseGamePlays".guess_count, excluded.guess_count)
              end,
              hint_count = case
                when excluded.status in ('won', 'lost') then excluded.hint_count
                else greatest(public."UniverseGamePlays".hint_count, excluded.hint_count)
              end,
              completed_at = case
                when excluded.status in ('won', 'lost') then timezone('utc', now())
                else public."UniverseGamePlays".completed_at
              end,
              updated_at = timezone('utc', now());
            """;

        await using var command = dataSource.CreateCommand(sql);
        command.Parameters.AddWithValue("universeId", universe.Id);
        command.Parameters.AddWithValue("gameId", gameId);
        command.Parameters.AddWithValue("mode", mode);
        command.Parameters.AddWithValue("participantKey", participantKey);
        command.Parameters.AddWithValue("status", status);
        command.Parameters.AddWithValue("guessCount", guessCount);
        command.Parameters.AddWithValue("hintCount", hintCount);

        return await command.ExecuteNonQueryAsync(cancellationToken) > 0;
    }

    private async Task<CurrentUniverseGameResponse?> GetGameAsync(
        UniverseDefinition universe,
        string whereClause,
        Action<NpgsqlCommand>? configureCommand,
        CancellationToken cancellationToken)
    {
        var hasQuoteTable = !string.IsNullOrWhiteSpace(universe.QuoteTableName);
        var hasEpisodeTitleTable = hasQuoteTable && !string.IsNullOrWhiteSpace(universe.EpisodeTitleTableName);
        var quoteJoin = !hasQuoteTable
            ? string.Empty
            : $"""
            left join {universe.QuoteTableName} as quotes
              on quotes.id = games.quote_id
            """;
        var episodeTitleJoin = hasEpisodeTitleTable
            ? $"""
            left join {universe.EpisodeTitleTableName} as episode_titles
              on episode_titles.id = quotes.episode_title_id
            """
            : string.Empty;

        var gameSql =
            $"""
            select
              games.id,
              games.datetime,
              {BuildQuoteProjection(hasQuoteTable, hasEpisodeTitleTable)},
              {BuildCharacterSelectProjection("characters", universe)}
            from {universe.GameTableName} as games
            join {universe.CharacterTableName} as characters
              on characters.id = games.character_id
            {quoteJoin}
            {episodeTitleJoin}
            where {whereClause}
            order by games.datetime desc
            limit 1;
            """;

        await using var gameCommand = dataSource.CreateCommand(gameSql);
        configureCommand?.Invoke(gameCommand);
        await using var gameReader = await gameCommand.ExecuteReaderAsync(cancellationToken);

        if (!await gameReader.ReadAsync(cancellationToken))
        {
            return null;
        }

        var resolvedGameId = gameReader.GetInt64(0);
        var playedAt = gameReader.GetDateTime(1);
        var quotePrompt = ReadQuotePrompt(gameReader, 2);
        var answerCharacter = ReadCharacter(gameReader, gameReader.GetOrdinal("quote_show") + 1, universe.AttributeDefinitions, resolvedGameId);

        await gameReader.CloseAsync();

        var characters = await LoadAllCharactersAsync(universe, resolvedGameId, cancellationToken);
        var modeStats = await LoadModeStatsAsync(universe, resolvedGameId, cancellationToken);
        var characterStats = modeStats.TryGetValue("character", out var resolvedCharacterStats)
            ? resolvedCharacterStats
            : EmptyModeStats();
        UniverseGameModeStatsResponse? quoteStats = null;

        if (hasQuoteTable)
        {
            quoteStats = modeStats.TryGetValue("quote", out var resolvedQuoteStats)
                ? resolvedQuoteStats
                : EmptyModeStats();
        }

        return new CurrentUniverseGameResponse(
            resolvedGameId,
            playedAt,
            universe.Id,
            universe.DisplayName,
            characterStats,
            quoteStats,
            universe.AttributeDefinitions,
            answerCharacter,
            quotePrompt,
            characters);
    }

    public async Task<PreviousUniverseGamesResponse> GetPreviousGamesAsync(
        UniverseDefinition universe,
        CancellationToken cancellationToken)
    {
        var previousGamesSql =
            $"""
            with ranked_games as (
              select
                games.id as game_id,
                games.datetime,
                row_number() over (order by games.datetime desc) as game_rank
              from {universe.GameTableName} as games
              where games.datetime <= now()
            )
            select
              game_id,
              datetime
            from ranked_games
            where game_rank > 1
            order by datetime desc;
            """;

        await using var previousGamesCommand = dataSource.CreateCommand(previousGamesSql);
        await using var previousGamesReader = await previousGamesCommand.ExecuteReaderAsync(cancellationToken);

        var games = new List<PreviousUniverseGameRecord>();

        while (await previousGamesReader.ReadAsync(cancellationToken))
        {
            games.Add(new PreviousUniverseGameRecord(
                previousGamesReader.GetInt64(0),
                previousGamesReader.GetDateTime(1)));
        }

        return new PreviousUniverseGamesResponse(
            universe.Id,
            universe.DisplayName,
            universe.AttributeDefinitions,
            games);
    }

    public async Task<ScheduledUniverseGameCreationResult> CreateScheduledGameAsync(
        UniverseDefinition universe,
        DateTime scheduledAtUtc,
        string selectionSeed,
        CancellationToken cancellationToken)
    {
        var scheduledAt = DateTime.SpecifyKind(scheduledAtUtc, DateTimeKind.Utc);
        await using var command = dataSource.CreateCommand(BuildScheduledGameQuery(universe));
        command.Parameters.AddWithValue("scheduledAtUtc", scheduledAt);
        command.Parameters.AddWithValue("selectionSeed", selectionSeed);

        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        await reader.ReadAsync(cancellationToken);

        var hasCharacters = reader.GetBoolean(0);
        var alreadyExists = reader.GetBoolean(1);
        long? gameId = reader.IsDBNull(2) ? null : reader.GetInt64(2);

        return new ScheduledUniverseGameCreationResult(
            Created: gameId.HasValue,
            AlreadyExists: alreadyExists,
            HasCharacters: hasCharacters,
            GameId: gameId);
    }

    internal static string BuildScheduledGameQuery(UniverseDefinition universe)
    {
        var quoteSelectionSql = string.IsNullOrWhiteSpace(universe.QuoteTableName)
            ? "select null::bigint as id where false"
            : $"""
              select
                quotes.id
              from {universe.QuoteTableName} as quotes
              join {universe.CharacterTableName} as speakers
                on speakers.id = quotes.character_id and speakers.is_active
              left join {universe.GameTableName} as games
                on games.quote_id = quotes.id
              group by quotes.id, quotes.quote_text
              order by
                count(games.id),
                coalesce(max(games.datetime), '-infinity'::timestamptz),
                md5(@selectionSeed || ':quote:' || quotes.id::text || ':' || quotes.quote_text)
              limit 1
            """;
        var insertColumns = string.IsNullOrWhiteSpace(universe.QuoteTableName)
            ? "(datetime, character_id)"
            : "(datetime, character_id, quote_id)";
        var insertValues = string.IsNullOrWhiteSpace(universe.QuoteTableName)
            ? "@scheduledAtUtc, chosen_character.id"
            : "@scheduledAtUtc, chosen_character.id, chosen_quote.id";

        return
            $"""
            with existing_game as (
              select 1 as found
              from {universe.GameTableName} as games
              where games.datetime = @scheduledAtUtc
            ),
            chosen_character as (
              select
                characters.id
              from {universe.CharacterTableName} as characters
              where characters.is_active
              order by random()
              limit 1
            ),
            chosen_quote as (
              {quoteSelectionSql}
            ),
            inserted_game as (
              insert into {universe.GameTableName} {insertColumns}
              select {insertValues}
              from chosen_character
              {(!string.IsNullOrWhiteSpace(universe.QuoteTableName) ? "left join chosen_quote on true" : string.Empty)}
              where not exists (select 1 from existing_game)
              returning id
            )
            select
              exists(select 1 from chosen_character) as has_characters,
              exists(select 1 from existing_game) as already_exists,
              (select id from inserted_game) as game_id;
            """;
    }

    private async Task<Dictionary<string, UniverseGameModeStatsResponse>> LoadModeStatsAsync(
        UniverseDefinition universe,
        long gameId,
        CancellationToken cancellationToken)
    {
        const string sql =
            """
            select
              plays.mode,
              count(*)::int as play_count,
              count(*) filter (where plays.status = 'won' and plays.hint_count = 0)::int as average_guess_sample_size,
              round(avg(plays.guess_count) filter (where plays.status = 'won' and plays.hint_count = 0)::numeric, 2) as average_guesses
            from public."UniverseGamePlays" as plays
            where plays.universe_id = @universeId
              and plays.game_id = @gameId
            group by plays.mode;
            """;

        await using var command = dataSource.CreateCommand(sql);
        command.Parameters.AddWithValue("universeId", universe.Id);
        command.Parameters.AddWithValue("gameId", gameId);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);

        var statsByMode = new Dictionary<string, UniverseGameModeStatsResponse>(StringComparer.OrdinalIgnoreCase);

        while (await reader.ReadAsync(cancellationToken))
        {
            var mode = reader.GetString(0);
            statsByMode[mode] = new UniverseGameModeStatsResponse(
                PlayCount: reader.GetInt32(1),
                AverageGuessSampleSize: reader.GetInt32(2),
                AverageGuesses: reader.IsDBNull(3) ? null : (double)reader.GetFieldValue<decimal>(3));
        }

        return statsByMode;
    }

    private static UniverseGameModeStatsResponse EmptyModeStats() =>
        new(
            PlayCount: 0,
            AverageGuessSampleSize: 0,
            AverageGuesses: null);

    private CurrentUniverseGameResponse BuildTemporaryGameResponse(
        UniverseDefinition universe,
        long sourceId,
        UniverseCharacterRecord answerCharacter,
        UniverseQuotePromptRecord? quotePrompt,
        IReadOnlyList<UniverseCharacterRecord> characters)
    {
        var quoteStats = string.IsNullOrWhiteSpace(universe.QuoteTableName)
            ? null
            : EmptyModeStats();

        return new CurrentUniverseGameResponse(
            sourceId,
            DateTime.UtcNow,
            universe.Id,
            universe.DisplayName,
            EmptyModeStats(),
            quoteStats,
            universe.AttributeDefinitions,
            answerCharacter,
            quotePrompt,
            characters);
    }

    private async Task<List<UniverseCharacterRecord>> LoadAllCharactersAsync(
        UniverseDefinition universe,
        long? gameId,
        CancellationToken cancellationToken)
    {
        var charactersSql =
            $"""
            select
              {BuildCharacterSelectProjection("characters", universe)}
            from {universe.CharacterTableName} as characters
            order by characters.display_name;
            """;

        await using var charactersCommand = dataSource.CreateCommand(charactersSql);
        await using var charactersReader = await charactersCommand.ExecuteReaderAsync(cancellationToken);

        var characters = new List<UniverseCharacterRecord>();

        while (await charactersReader.ReadAsync(cancellationToken))
        {
            // Keep the full catalog for restoring previous guesses, but restrict new submissions.
            characters.Add(ReadCharacter(charactersReader, 0, universe.AttributeDefinitions, gameId));
        }

        return characters;
    }

    private async Task<UniverseCharacterRecord?> LoadRandomCharacterAsync(
        UniverseDefinition universe,
        CancellationToken cancellationToken)
    {
        await using var command = dataSource.CreateCommand(BuildRandomCharacterQuery(universe));
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);

        return await reader.ReadAsync(cancellationToken)
            ? ReadCharacter(reader, 0, universe.AttributeDefinitions)
            : null;
    }

    internal static string BuildRandomCharacterQuery(UniverseDefinition universe) =>
        $"""
        select {BuildCharacterSelectProjection("characters", universe)}
        from {universe.CharacterTableName} as characters
        where characters.is_active
        order by random()
        limit 1;
        """;

    private async Task<UniverseCharacterRecord?> LoadCharacterByIdAsync(
        UniverseDefinition universe,
        long characterId,
        CancellationToken cancellationToken)
    {
        var sql =
            $"""
            select
              {BuildCharacterSelectProjection("characters", universe)}
            from {universe.CharacterTableName} as characters
            where characters.id = @characterId
            limit 1;
            """;

        await using var command = dataSource.CreateCommand(sql);
        command.Parameters.AddWithValue("characterId", characterId);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);

        return await reader.ReadAsync(cancellationToken)
            ? ReadCharacter(reader, 0, universe.AttributeDefinitions)
            : null;
    }

    private async Task<UniverseQuotePromptRecord?> LoadRandomQuotePromptAsync(
        UniverseDefinition universe,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(universe.QuoteTableName))
        {
            return null;
        }

        await using var command = dataSource.CreateCommand(BuildRandomQuoteQuery(universe));
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);

        return await reader.ReadAsync(cancellationToken)
            ? ReadQuotePrompt(reader, 0)
            : null;
    }

    internal static string BuildRandomQuoteQuery(UniverseDefinition universe)
    {
        var hasEpisodeTitleTable = !string.IsNullOrWhiteSpace(universe.EpisodeTitleTableName);
        var episodeTitleJoin = hasEpisodeTitleTable
            ? $"""
            left join {universe.EpisodeTitleTableName} as episode_titles
              on episode_titles.id = quotes.episode_title_id
            """
            : string.Empty;
        return
            $"""
            select
              {BuildQuoteProjection(true, hasEpisodeTitleTable)}
            from {universe.QuoteTableName} as quotes
            join {universe.CharacterTableName} as speakers
              on speakers.id = quotes.character_id and speakers.is_active
            {episodeTitleJoin}
            order by random()
            limit 1;
            """;
    }

    private static string BuildQuoteProjection(bool hasQuoteTable, bool hasEpisodeTitleTable)
    {
        if (!hasQuoteTable) return """
            null::bigint as quote_id, null::bigint as quote_character_id, null::text as quote_text,
            null::integer as season_number, null::integer as episode_number,
            null::text as quote_episode_title, null::text as quote_show
            """;

        return $"""
            quotes.id as quote_id, quotes.character_id as quote_character_id, quotes.quote_text,
            quotes.season_number, quotes.episode_number,
            {(hasEpisodeTitleTable ? "episode_titles.title" : "null::text")} as quote_episode_title,
            {(hasEpisodeTitleTable ? "to_jsonb(episode_titles)->>'show'" : "null::text")} as quote_show
            """;
    }

    private static string BuildCharacterSelectProjection(
        string tableAlias,
        UniverseDefinition universe)
    {
        const string indent = "              ";
        var qualifiedPrefix = $"{tableAlias}.";
        var columns = new List<string>
        {
            $"{qualifiedPrefix}id",
            $"{qualifiedPrefix}display_name",
            $"{qualifiedPrefix}aliases",
            $"{qualifiedPrefix}portrait_url",
        };

        columns.AddRange(universe.AttributeDefinitions.Select(definition => $"{qualifiedPrefix}{definition.ColumnName}"));
        columns.Add($"{qualifiedPrefix}is_active");
        columns.Add($"{qualifiedPrefix}inactive_after_game_id");
        // Before the multi-show migration this catalog contains only GOT characters.
        columns.Add(universe.Id == "got"
            ? $"coalesce(to_jsonb({tableAlias})->>'show', 'got') as character_show"
            : "null::text as character_show");
        columns.Add(PrequelPortraits.KeyProjection(universe, tableAlias));
        // Existing catalogs have only a primary show until a crossover is recorded.
        columns.Add(universe.Id == "got" ? $"to_jsonb({tableAlias})->>'additional_shows'" : "null::text");

        return string.Join($",\n{indent}", columns);
    }

    private static UniverseCharacterRecord ReadCharacter(
        NpgsqlDataReader reader,
        int offset,
        IReadOnlyList<UniverseAttributeDefinition> attributeDefinitions,
        long? gameId = null)
    {
        var attributes = new Dictionary<string, JsonElement>(StringComparer.OrdinalIgnoreCase);

        for (var attributeIndex = 0; attributeIndex < attributeDefinitions.Count; attributeIndex++)
        {
            var definition = attributeDefinitions[attributeIndex];
            var ordinal = offset + 4 + attributeIndex;

            attributes[definition.Key] = definition.Kind switch
            {
                "boolean" => JsonSerializer.SerializeToElement(reader.GetBoolean(ordinal)),
                "list" => JsonSerializer.SerializeToElement(reader.GetFieldValue<string[]>(ordinal)),
                "number" => JsonSerializer.SerializeToElement(reader.GetInt32(ordinal)),
                _ => JsonSerializer.SerializeToElement(reader.GetString(ordinal)),
            };
        }

        return new UniverseCharacterRecord(
            reader.GetInt64(offset),
            reader.GetString(offset + 1),
            reader.GetFieldValue<string[]>(offset + 2),
            PrequelPortraits.Resolve(reader.IsDBNull(offset + 3) ? null : reader.GetString(offset + 3),
                reader.IsDBNull(offset + 7 + attributeDefinitions.Count) ? null : reader.GetString(offset + 7 + attributeDefinitions.Count)),
            attributes,
            UniverseCharacterEligibility.CanGuess(
                reader.GetBoolean(offset + 4 + attributeDefinitions.Count),
                reader.IsDBNull(offset + 5 + attributeDefinitions.Count)
                    ? null : reader.GetInt64(offset + 5 + attributeDefinitions.Count),
                gameId),
            reader.IsDBNull(offset + 6 + attributeDefinitions.Count)
                ? null : reader.GetString(offset + 6 + attributeDefinitions.Count),
            reader.IsDBNull(offset + 8 + attributeDefinitions.Count)
                ? null : JsonSerializer.Deserialize<string[]>(reader.GetString(offset + 8 + attributeDefinitions.Count)));
    }

    private static UniverseQuotePromptRecord? ReadQuotePrompt(
        NpgsqlDataReader reader,
        int offset)
    {
        if (reader.IsDBNull(offset))
        {
            return null;
        }

        return new UniverseQuotePromptRecord(
            reader.GetInt64(offset),
            reader.GetInt64(offset + 1),
            reader.GetString(offset + 2),
            reader.GetInt32(offset + 3),
            reader.GetInt32(offset + 4),
            reader.IsDBNull(offset + 5) ? null : reader.GetString(offset + 5),
            reader.IsDBNull(offset + 6) ? null : reader.GetString(offset + 6));
    }
}
