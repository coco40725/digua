namespace Digua.Extractor.CSharp.Tests.Specs.Unresolved;

[Trait("Feature", "讀不到的地方照實寫出來")]
[Trait("Rule", "C# 專案讀不進來時，會列出它並標成略過，附上失敗的原因")]
public sealed class SkippedProjects
{
    [Fact(DisplayName = "專案檔的內容不完整，專案標成略過，原因寫出 build 的錯誤代碼，分析照樣結束")]
    public void RepositoryWhoseOnlyProjectCannotBeLoaded_ReportsTheProjectAsSkipped()
    {
        var snapshot = ExtractedSnapshot.ExtractFiles(new Dictionary<string, string>
        {
            ["Broken.csproj"] = "<Project Sdk=\"Microsoft.NET.Sdk\"><PropertyGroup>",
        });
        var project = snapshot.GetProperty("projects")[0];

        Assert.Equal("Broken.csproj", project.GetProperty("path").GetString());
        Assert.Equal("skipped", project.GetProperty("status").GetString());
        Assert.Contains("MSB4025", project.GetProperty("reason").GetString(), StringComparison.Ordinal);
    }
}
