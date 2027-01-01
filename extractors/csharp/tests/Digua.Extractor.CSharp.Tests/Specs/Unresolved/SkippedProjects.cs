using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests.Specs.Unresolved;

[Trait("Feature", "讀不到的地方照實寫出來")]
[Trait("Rule", "C# 專案讀不進來時，會列出它並標成略過")]
public sealed class SkippedProjects
{
    [Fact(DisplayName = "專案檔的內容不完整，專案標成略過，分析照樣結束")]
    public void RepositoryWhoseOnlyProjectCannotBeLoaded_ReportsTheProjectAsSkipped()
    {
        var repositoryRoot = Directory.CreateTempSubdirectory("digua-broken-").FullName;

        try
        {
            File.WriteAllText(Path.Combine(repositoryRoot, "Broken.csproj"), "<Project Sdk=\"Microsoft.NET.Sdk\"><PropertyGroup>");

            var request = JsonSerializer.Serialize(new { protocol_version = 1, repository_root = repositoryRoot, revision = "broken" });
            var project = JsonDocument.Parse(ExtractedSnapshot.RunExtractor(request)).RootElement.GetProperty("projects")[0];

            Assert.Equal("Broken.csproj", project.GetProperty("path").GetString());
            Assert.Equal("skipped", project.GetProperty("status").GetString());
        }
        finally
        {
            Directory.Delete(repositoryRoot, recursive: true);
        }
    }
}
