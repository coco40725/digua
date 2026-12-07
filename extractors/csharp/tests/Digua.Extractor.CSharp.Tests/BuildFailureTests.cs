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

    [Fact]
    public void SdkPathsInheritedFromAParentBuild_DoNotLeakIntoTheProjectBuild()
    {
        var repositoryRoot = Directory.CreateTempSubdirectory("digua-inherited-").FullName;

        try
        {
            File.WriteAllText(Path.Combine(repositoryRoot, "Lib.csproj"), "<Project Sdk=\"Microsoft.NET.Sdk\"><PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup></Project>");
            File.WriteAllText(Path.Combine(repositoryRoot, "Greeter.cs"), "public static class Greeter { public static string Greet() => \"hi\"; }");

            var request = JsonSerializer.Serialize(new { protocol_version = 1, repository_root = repositoryRoot, revision = "inherited" });
            var environment = new Dictionary<string, string>
            {
                ["MSBuildExtensionsPath"] = Path.Combine(repositoryRoot, "missing-sdk"),
                ["MSBuildSDKsPath"] = Path.Combine(repositoryRoot, "missing-sdk", "Sdks"),
            };
            var project = JsonDocument.Parse(ExtractedSnapshot.RunExtractor(request, environment)).RootElement.GetProperty("projects")[0];

            Assert.Equal("analyzed", project.GetProperty("status").GetString());
        }
        finally
        {
            Directory.Delete(repositoryRoot, recursive: true);
        }
    }
}
