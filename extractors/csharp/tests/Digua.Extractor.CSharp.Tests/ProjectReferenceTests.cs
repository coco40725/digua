using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Kind", "格式契約")]
public sealed class ProjectReferenceTests(ExtractedSnapshot snapshot)
{
    [Fact]
    public void ProjectWithoutProjectReferences_LeavesTheFieldOut()
    {
        var project = FindProject("Shop/Shop.csproj");

        Assert.False(project.TryGetProperty("references", out _));
    }

    private JsonElement FindProject(string projectPath)
    {
        return snapshot.Root.GetProperty("projects").EnumerateArray()
            .Single(project => project.GetProperty("path").GetString() == projectPath);
    }
}
