using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests.Specs.RunAnalysis;

[Trait("Feature", "執行和取消分析")]
[Trait("Rule", "環境變數帶著別的 build 留下的 SDK 路徑，也不影響分析")]
public sealed class InheritedSdkPaths
{
    [Fact(DisplayName = "環境變數指到不存在的 SDK，專案照樣分析完成")]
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
