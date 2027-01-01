using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests.Specs.BoundaryRules;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "相依規則")]
[Trait("Rule", "會記下 C# 專案參考了 repo 裡的哪些專案")]
public sealed class ReferencedProjects(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "測試專案只列出它參考的 `Shop`")]
    public void ProjectReferences_ListOnlyProjectsInTheRepository()
    {
        Assert.Equal(["Shop"], ListReferences("Shop.Tests/Shop.Tests.csproj"));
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
