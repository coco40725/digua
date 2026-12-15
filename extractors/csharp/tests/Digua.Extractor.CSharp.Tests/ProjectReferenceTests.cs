using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class ProjectReferenceTests(ExtractedSnapshot snapshot)
{
    [Fact]
    public void ProjectReferences_ListOnlyProjectsInTheRepository()
    {
        Assert.Equal(["Shop"], ListReferences("Shop.Tests/Shop.Tests.csproj"));
    }

    [Fact]
    public void ProjectWithoutProjectReferences_LeavesTheFieldOut()
    {
        var project = FindProject("Shop/Shop.csproj");

        Assert.False(project.TryGetProperty("references", out _));
    }

    private IReadOnlyList<string> ListReferences(string projectPath)
    {
        return FindProject(projectPath).GetProperty("references").EnumerateArray()
            .Select(reference => reference.GetString()!)
            .ToList();
    }

    private JsonElement FindProject(string projectPath)
    {
        return snapshot.Root.GetProperty("projects").EnumerateArray()
            .Single(project => project.GetProperty("path").GetString() == projectPath);
    }
}
