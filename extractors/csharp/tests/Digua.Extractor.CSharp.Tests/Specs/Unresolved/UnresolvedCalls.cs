namespace Digua.Extractor.CSharp.Tests.Specs.Unresolved;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "讀不到的地方照實寫出來")]
[Trait("Rule", "呼叫的對象找不到或執行時才知道，會標成讀不到")]
public sealed class UnresolvedCalls(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "外掛宣告成 `dynamic`，呼叫它的 `Execute` 記成讀不到，附上那段程式")]
    public void CallOnADynamicValue_IsRecordedAsDynamic()
    {
        var entry = snapshot.Root.GetProperty("unresolved").EnumerateArray()
            .Single(unresolved => unresolved.GetProperty("from").GetString()!.Contains("LegacyCustomers.RunPlugin", StringComparison.Ordinal));

        Assert.Equal("dynamic", entry.GetProperty("reason").GetString());
        Assert.Equal("plugin.Execute", entry.GetProperty("detail").GetString());
    }

    [Fact(DisplayName = "呼叫不存在的 `Warehouse.Reserve`，專案照樣分析，那次呼叫記成讀不到")]
    public void CallToAMissingType_IsRecordedAsAnUnresolvedSymbol()
    {
        var files = ExtractedSnapshot.ExtractFiles(new Dictionary<string, string>
        {
            ["Shop.csproj"] = "<Project Sdk=\"Microsoft.NET.Sdk\"><PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup></Project>",
            ["Orders.cs"] = "public static class Orders { public static void Load() => Warehouse.Reserve(1); }",
        });
        var entry = files.GetProperty("unresolved").EnumerateArray().Single();

        Assert.Equal("analyzed", files.GetProperty("projects")[0].GetProperty("status").GetString());
        Assert.Equal("unresolved-symbol", entry.GetProperty("reason").GetString());
        Assert.Equal("Warehouse.Reserve", entry.GetProperty("detail").GetString());
    }
}
