using System.Text.Json;
using System.Text.Json.Serialization;

namespace Characterdle.Server.Features.UniverseGames;

public sealed record UniverseCharacterRecord(
    long Id,
    string DisplayName,
    IReadOnlyList<string> Aliases,
    string? PortraitUrl,
    IReadOnlyDictionary<string, JsonElement> Attributes,
    bool CanGuess = true,
    string? Show = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string[]? AdditionalShows = null);
