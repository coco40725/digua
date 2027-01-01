namespace Digua.Extractor.CSharp.Tests.Specs.SqlTables;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "從 SQL 找出讀寫哪張表")]
[Trait("Rule", "SQL 看條件決定時，每一種可能都記，最多 32 種")]
public sealed class ConditionalText(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "用 `?:` 二選一，正式表和封存表都記")]
    public void ConditionalBetweenConstants_GivesOneSqlPerBranch()
    {
        Assert.Equal(["SELECT id FROM ads.creative", "SELECT id FROM ads.creative_archive"], snapshot.ListSql("ComposedQueries.FindByStateAsync"));
        Assert.False(snapshot.HasDynamicSql("ComposedQueries.FindByStateAsync"));
    }

    [Fact(DisplayName = "用 `switch` 三選一，三張表都記")]
    public void SwitchExpression_GivesOneSqlPerArm()
    {
        var sql = snapshot.ListSql("ComposedQueries.FindBySizeAsync");

        Assert.Equal(["SELECT id FROM ads.creative_large", "SELECT id FROM ads.creative_medium", "SELECT id FROM ads.creative_small"], sql);
        Assert.False(snapshot.HasDynamicSql("ComposedQueries.FindBySizeAsync"));
    }

    [Fact(DisplayName = "選表名的判斷寫在另一個方法裡，兩張表都記")]
    public void ConditionalInsideAHelper_GivesEachBranch()
    {
        Assert.Equal(["SELECT id FROM shop.order_archive", "SELECT id FROM shop.orders"], snapshot.ListSql("OrderDbAccess.FindByKindAsync"));
    }

    [Fact(DisplayName = "兩種開頭接同一段 `WHERE`，記成兩句完整的 SQL")]
    public void ConditionalWhoseConditionIsUnknown_GivesBothBranches()
    {
        var sql = snapshot.ListSql("AdQueries.FindFilteredAsync");

        Assert.Equal(["SELECT id FROM ads.creative WHERE deleted = 0", "SELECT id FROM ads.creative_archive WHERE deleted = 0"], sql);
        Assert.False(snapshot.HasDynamicSql("AdQueries.FindFilteredAsync"));
    }

    [Fact(DisplayName = "`if` 裡把 SQL 換成封存表，兩句都記")]
    public void LocalReplacedInABranch_GetsBothValues()
    {
        Assert.Equal(["SELECT id FROM ads.pixel", "SELECT id FROM ads.pixel_archive"], snapshot.ListSql("AdQueries.FindPixelsOrArchiveAsync"));
        Assert.False(snapshot.HasDynamicSql("AdQueries.FindPixelsOrArchiveAsync"));
    }

    [Fact(DisplayName = "條件一開始是空字串或 `null`，有加和沒加的兩句都記")]
    public void StringEmptyAndNull_AreEmptyText()
    {
        var live = snapshot.ListSql("ComposedQueries.FindOptionallyLiveAsync");
        var sorted = snapshot.ListSql("ComposedQueries.FindSortedAsync");

        Assert.Equal(["SELECT id FROM ads.creative_live", "SELECT id FROM ads.creative_live WHERE live = 1"], live);
        Assert.Equal(["SELECT id FROM ads.creative_sorted", "SELECT id FROM ads.creative_sorted ORDER BY id"], sorted);
        Assert.False(snapshot.HasDynamicSql("ComposedQueries.FindOptionallyLiveAsync") || snapshot.HasDynamicSql("ComposedQueries.FindSortedAsync"));
    }

    [Fact(DisplayName = "三種情況有一種直接丟錯，只記另外兩張表")]
    public void ThrowingBranch_IsNotAValue()
    {
        Assert.Equal(["SELECT id FROM ads.creative_one", "SELECT id FROM ads.creative_two"], snapshot.ListSql("ComposedQueries.FindByKindOrThrowAsync"));
        Assert.False(snapshot.HasDynamicSql("ComposedQueries.FindByKindOrThrowAsync"));
    }

    [Fact(DisplayName = "呼叫時已經寫死 `false`，只記那一邊的表")]
    public void ConditionOnABoolPassedByTheCaller_PicksThatBranch()
    {
        Assert.Equal(["SELECT id FROM ads.creative WHERE deleted = 0"], snapshot.ListSql("ComposedQueries.FindLiveAsync"));
    }

    [Fact(DisplayName = "排列組合有 64 種，只記 32 句")]
    public void Candidates_StopAtThirtyTwo()
    {
        Assert.Equal(32, snapshot.ListSql("ComposedQueries.FindManyShapesAsync").Count);
    }
}
