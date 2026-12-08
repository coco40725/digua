namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class DatabaseKindTests(ExtractedSnapshot snapshot)
{
    [Fact]
    public void ProviderSetOnTheOptionsBuilder_IsTheDatabaseKind_AndASameNamedMethodElsewhereIsNot()
    {
        var databaseKinds = snapshot.Root.GetProperty("database_kinds").EnumerateArray().Select(kind => kind.GetString()).ToList();

        Assert.Equal(["mysql"], databaseKinds);
    }
}
