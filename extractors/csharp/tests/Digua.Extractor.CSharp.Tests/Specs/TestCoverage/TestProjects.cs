namespace Digua.Extractor.CSharp.Tests.Specs.TestCoverage;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "測試覆蓋")]
[Trait("Rule", "測試專案和測試檔也會讀，看得出測到哪些程式")]
public sealed class TestProjects(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "四個 C# 專案都讀到，包括測試專案")]
    public void TestProject_IsAnalyzedLikeAnyOtherProject()
    {
        var projectPaths = snapshot.Root.GetProperty("projects").EnumerateArray().Select(project => project.GetProperty("path").GetString()).ToList();

        Assert.Equal(["Shop.Host/Shop.Host.csproj", "Shop.Jobs/Shop.Jobs.csproj", "Shop.Tests/Shop.Tests.csproj", "Shop/Shop.csproj"], projectPaths);
    }

    [Fact(DisplayName = "折扣測試連到折扣規則")]
    public void TestMethod_IsLinkedToTheCodeItTests()
    {
        Assert.True(snapshot.HasEdge("calls", "exact", "OrderTests.Discount_TakesTenPercentOff", "DiscountRule.Compute(System.Decimal)"));
    }
}
