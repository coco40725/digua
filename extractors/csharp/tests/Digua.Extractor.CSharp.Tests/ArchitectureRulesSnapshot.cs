using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests;

[CollectionDefinition(Name)]
public sealed class ArchitectureRulesSnapshotCollection : ICollectionFixture<ArchitectureRulesSnapshot>
{
    public const string Name = "architecture rules snapshot";
}

/// <summary>對 fixtures/csharp/architecture-rules 實際執行一次 extractor 得到的快照。</summary>
public sealed class ArchitectureRulesSnapshot
{
    public ArchitectureRulesSnapshot()
    {
        var fixtureRoot = ExtractedSnapshot.FindFixtureRoot("architecture-rules");
        var request = JsonSerializer.Serialize(new { protocol_version = 1, repository_root = fixtureRoot, revision = "fixture" });

        Root = JsonDocument.Parse(ExtractedSnapshot.RunExtractor(request)).RootElement.Clone();
    }

    public JsonElement Root { get; }

    public JsonElement FindConfig(string path)
    {
        return Root.GetProperty("boundary_configs").EnumerateArray().Single(config => config.GetProperty("path").GetString() == path);
    }

    public JsonElement FindRule(string path, string name)
    {
        return FindConfig(path).GetProperty("rules").EnumerateArray().Single(rule => rule.GetProperty("name").GetString() == name);
    }
}
