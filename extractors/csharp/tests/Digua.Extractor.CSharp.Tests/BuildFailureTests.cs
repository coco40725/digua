using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests;

public sealed class BuildFailureTests
{
    [Fact]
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
