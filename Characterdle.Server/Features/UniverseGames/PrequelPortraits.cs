using System.Text.Json;

namespace Characterdle.Server.Features.UniverseGames;

internal static class PrequelPortraits
{
    private static readonly Dictionary<string, string> ByKey = Load();
    private static readonly Dictionary<string, string> ByUrl = ByKey.ToDictionary(kv => kv.Value, kv => kv.Key);

    private static Dictionary<string, string> Load()
    {
        using var stream = typeof(PrequelPortraits).Assembly.GetManifestResourceStream("Characterdle.PrequelPortraits.json")
            ?? throw new InvalidOperationException("Missing bundled portrait catalog.");
        return JsonSerializer.Deserialize<string[]>(stream)!.ToDictionary(key => key,
            key => $"/images/prequels/{key.Replace(':', '/')}.webp");
    }

    public static string? Resolve(string? storedUrl, string? key) =>
        !string.IsNullOrWhiteSpace(storedUrl) ? storedUrl : key is null ? null : ByKey.GetValueOrDefault(key);

    public static string? KeyForUrl(string url) => ByUrl.GetValueOrDefault(url);

    // Older catalogs do not have a catalog_key column.
    public static string GotKeyProjection(string alias) => $"to_jsonb({alias})->>'catalog_key'";

    public static string KeyProjection(UniverseDefinition universe, string alias) =>
        universe.Id == "got" ? GotKeyProjection(alias) : "null::text";
}
