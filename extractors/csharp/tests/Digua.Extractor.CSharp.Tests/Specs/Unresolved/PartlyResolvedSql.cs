namespace Digua.Extractor.CSharp.Tests.Specs.Unresolved;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "讀不到的地方照實寫出來")]
[Trait("Rule", "只有部分情況讀得到 SQL 時，讀得到的照列，另外註明有讀不到的")]
public sealed class PartlyResolvedSql(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "預設查 `ads.pixel` 照記，由使用者指定的那種標成讀不到")]
    public void BranchAssigningAnUnknownValue_KeepsTheKnownValueAndIsRecordedAsDynamicSql()
    {
        Assert.Equal(["SELECT id FROM ads.pixel"], snapshot.ListSql("ComposedQueries.FindPixelsOrInputAsync"));
        Assert.True(snapshot.HasDynamicSql("ComposedQueries.FindPixelsOrInputAsync"));
    }
}
