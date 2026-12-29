namespace Digua.Extractor.CSharp.Tests.Specs.TestList;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "測試清單")]
[Trait("Rule", "標在類別和方法上的標籤，都算這個測試的")]
public sealed class CaseTags(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "類別標了功能「庫存」，方法標了規則「登入後看得到庫存」：兩個都列出來")]
    public void Tags_ComeFromTheClassAndTheMethod()
    {
        var tags = ListedTests.Find(snapshot, "打開庫存頁").GetProperty("tags").EnumerateArray().Select(tag => $"{tag.GetProperty("name").GetString()}={tag.GetProperty("value").GetString()}");

        Assert.Equal(["Feature=庫存", "Rule=登入後看得到庫存"], tags);
    }
}
