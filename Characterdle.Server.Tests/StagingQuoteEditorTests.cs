using Characterdle.Server.Features.Admin;
using Npgsql;
using Xunit;

namespace Characterdle.Server.Tests;

public sealed class StagingQuoteEditorTests
{
    private sealed class StagingOnlyAttribute : FactAttribute
    {
        public StagingOnlyAttribute()
        {
            if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("CHARACTERDLE_STAGING_QUOTE_TEST")))
                Skip = "Opt-in staging rollback test.";
        }
    }

    [StagingOnly]
    public async Task BothPremieresSaveWithTheRightSpeakerAndEpisode()
    {
        await using var connection = new NpgsqlConnection(Environment.GetEnvironmentVariable("CHARACTERDLE_STAGING_QUOTE_TEST"));
        await connection.OpenAsync();
        await using var tx = await connection.BeginTransactionAsync();
        await using (var guard = new NpgsqlCommand("""
            do $characterdle_target$
            begin
              if pg_catalog.current_database() is distinct from 'postgres'
                 or (select system_identifier::text from pg_catalog.pg_control_system()) is distinct from '7666007964130682852' then
                raise exception 'Wrong database: this script is for Characterdle staging (fapgcgwqqhfeqtgzpwdu) only.';
              end if;
            end
            $characterdle_target$;
            """, connection, tx)) await guard.ExecuteNonQueryAsync();

        var cases = new[] {
            ("hotd", "hotd:otto-hightower", "The Heirs of the Dragon", "Lady Rhea is your wife. A good and honorable lady of the Vale."),
            ("akotsk", "akotsk:duncan-the-tall", "The Hedge Knight", "Go to sleep, boy."),
        };
        NewAdminQuote? previous = null;
        foreach (var (show, key, title, text) in cases)
        {
            await using var refs = new NpgsqlCommand("""
                select c.id, t.id from public."GOTCharacters" c join public."GOTEpisodeTitles" t on t.show=c.show
                where c.catalog_key=@key and t.show=@show and t.season_number=1 and t.episode_number=1 and t.title=@title
                """, connection, tx);
            refs.Parameters.AddWithValue("key", key);
            refs.Parameters.AddWithValue("show", show);
            refs.Parameters.AddWithValue("title", title);
            NewAdminQuote quote;
            await using (var r = await refs.ExecuteReaderAsync())
            {
                Assert.True(await r.ReadAsync(), $"Missing staging speaker or episode for {show}.");
                quote = new(r.GetInt64(0), text, 1, 1, r.GetInt64(1), show);
            }
            Assert.Null(AdminCatalogValidation.Validate(quote.AsEdit()));
            var request = new CreateAdminQuote(Guid.NewGuid(), quote);
            var saved = await AdminCatalogCreator.CreateQuoteOnceAsync(connection, tx, request, default);
            Assert.Equal(saved, await AdminCatalogCreator.CreateQuoteOnceAsync(connection, tx, request, default));
            await using var verify = new NpgsqlCommand("""
                select c.catalog_key,t.show,t.title,q.quote_text from public."GOTQuotes" q
                join public."GOTCharacters" c on c.id=q.character_id join public."GOTEpisodeTitles" t on t.id=q.episode_title_id
                where q.id=@id and (q.season_number,q.episode_number)=(t.season_number,t.episode_number)
                """, connection, tx);
            verify.Parameters.AddWithValue("id", saved.Id);
            await using (var r = await verify.ExecuteReaderAsync())
            {
                Assert.True(await r.ReadAsync());
                Assert.Equal((key, show, title, text), (r.GetString(0), r.GetString(1), r.GetString(2), r.GetString(3)));
                Assert.Equal(show, saved.Show);
            }
            if (previous is not null)
            {
                await Assert.ThrowsAsync<AdminCatalogValidationException>(() => AdminCatalogCreator.CreateQuoteOnceAsync(connection, tx,
                    new(Guid.NewGuid(), quote with { EpisodeTitleId = previous.EpisodeTitleId }), default));
                await Assert.ThrowsAsync<AdminCatalogValidationException>(() => AdminCatalogCreator.CreateQuoteOnceAsync(connection, tx,
                    new(Guid.NewGuid(), quote with { CharacterId = previous.CharacterId }), default));
            }
            previous = quote;
        }
        await tx.RollbackAsync();
    }
}
