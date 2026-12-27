namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class SqlCandidateTests(ExtractedSnapshot snapshot)
{
    [Fact]
    public void ConditionalBetweenConstants_GivesOneSqlPerBranch()
    {
        Assert.Equal(["SELECT id FROM ads.creative", "SELECT id FROM ads.creative_archive"], snapshot.ListSql("ComposedQueries.FindByStateAsync"));
        Assert.False(snapshot.HasDynamicSql("ComposedQueries.FindByStateAsync"));
    }

    [Fact]
    public void ConditionOnABoolPassedByTheCaller_PicksThatBranch()
    {
        Assert.Equal(["SELECT id FROM ads.creative WHERE deleted = 0"], snapshot.ListSql("ComposedQueries.FindLiveAsync"));
    }

    [Fact]
    public void BranchAssigningAnUnknownValue_KeepsTheKnownValueAndIsRecordedAsDynamicSql()
    {
        Assert.Equal(["SELECT id FROM ads.pixel"], snapshot.ListSql("ComposedQueries.FindPixelsOrInputAsync"));
        Assert.True(snapshot.HasDynamicSql("ComposedQueries.FindPixelsOrInputAsync"));
    }

    [Fact]
    public void AssignmentAtTheDeclaringLevel_ReplacesTheEarlierValue()
    {
        Assert.Equal(["SELECT id FROM ads.pixel_v2"], snapshot.ListSql("ComposedQueries.FindReplacedPixelsAsync"));
    }

    [Fact]
    public void Candidates_StopAtThirtyTwo()
    {
        Assert.Equal(32, snapshot.ListSql("ComposedQueries.FindManyShapesAsync").Count);
    }

    [Fact]
    public void StringEmptyAndNull_AreEmptyText()
    {
        var live = snapshot.ListSql("ComposedQueries.FindOptionallyLiveAsync");
        var sorted = snapshot.ListSql("ComposedQueries.FindSortedAsync");

        Assert.Equal(["SELECT id FROM ads.creative_live", "SELECT id FROM ads.creative_live WHERE live = 1"], live);
        Assert.Equal(["SELECT id FROM ads.creative_sorted", "SELECT id FROM ads.creative_sorted ORDER BY id"], sorted);
        Assert.False(snapshot.HasDynamicSql("ComposedQueries.FindOptionallyLiveAsync") || snapshot.HasDynamicSql("ComposedQueries.FindSortedAsync"));
    }

    [Fact]
    public void ThrowingBranch_IsNotAValue()
    {
        Assert.Equal(["SELECT id FROM ads.creative_one", "SELECT id FROM ads.creative_two"], snapshot.ListSql("ComposedQueries.FindByKindOrThrowAsync"));
        Assert.False(snapshot.HasDynamicSql("ComposedQueries.FindByKindOrThrowAsync"));
    }

    [Fact]
    public void ListAndSetJoined_KeepEveryAddedPieceInOrder()
    {
        var sql = snapshot.ListSql("ComposedQueries.FindFilteredCreativesAsync");

        Assert.Equal(["SELECT c.id FROM ads.creative c JOIN ads.layout l ON l.code = c.layout_code WHERE (c.deleted = 0) AND (c.live = 1) AND (l.width > 0)"], sql);
    }

    [Fact]
    public void DictionaryLookedUpByEachKey_GivesTheMatchingValues()
    {
        var sql = snapshot.ListSql("ComposedQueries.FindWithJoinsAsync");

        Assert.Equal(["SELECT c.id FROM ads.creative c JOIN ads.layout l ON l.code = c.layout_code JOIN ads.pixel p ON p.creative_id = c.id"], sql);
    }

    [Fact]
    public void DictionaryWithIndexInitializer_IsLookedUp()
    {
        Assert.Equal(["SELECT c.id FROM ads.creative c JOIN ads.layout_indexed l ON l.code = c.layout_code"], snapshot.ListSql("ComposedQueries.FindIndexedJoinAsync"));
    }

    [Fact]
    public void ListPassedToAnotherMethod_IsRecordedAsDynamicSql()
    {
        Assert.Empty(snapshot.ListSql("ComposedQueries.FindWithSharedFiltersAsync"));
        Assert.True(snapshot.HasDynamicSql("ComposedQueries.FindWithSharedFiltersAsync"));
    }

    [Fact]
    public void StringBuilder_AppendsEveryPieceInOrder()
    {
        var sql = snapshot.ListSql("ComposedQueries.FindBuiltAsync");

        Assert.Equal(["SELECT c.id FROM ads.creative c\nJOIN ads.layout l ON l.code = c.layout_code WHERE c.id > 10 AND c.kind = 'banner'"], sql);
    }

    [Fact]
    public void StringBuilderPassedToAnotherMethod_IsRecordedAsDynamicSql()
    {
        Assert.Empty(snapshot.ListSql("ComposedQueries.FindBuiltElsewhereAsync"));
        Assert.True(snapshot.HasDynamicSql("ComposedQueries.FindBuiltElsewhereAsync"));
    }

    [Fact]
    public void ReadonlyFieldSetInTheConstructor_GetsTheSqlOfEveryConstruction()
    {
        var sql = snapshot.ListSql("CreativeAction.ExecuteAsync");

        Assert.Equal(["DELETE FROM ads.creative_archive", "UPDATE ads.creative SET live = 0", "UPDATE ads.creative SET live = 1"], sql);
        Assert.False(snapshot.HasDynamicSql("CreativeAction.ExecuteAsync"));
    }

    [Fact]
    public void SqlPassedToAPrivatelyHeldObject_NamesTheClassHoldingIt()
    {
        var holders = snapshot.MapSqlHolders("CodeList.LoadAsync");

        Assert.Equal(["cs:Shop:T:Shop.Ads.MachineCodes"], holders["SELECT code FROM ads.machine"]);
        Assert.Equal(["cs:Shop:T:Shop.Ads.ThicknessCodes"], holders["SELECT code FROM ads.thickness"]);
    }

    [Fact]
    public void SqlPassedToAnObjectHandedOut_NamesNoHolder()
    {
        Assert.Empty(snapshot.MapSqlHolders("CodeList.LoadAsync")["SELECT code FROM ads.shared"]);
        Assert.All(snapshot.MapSqlHolders("CreativeAction.ExecuteAsync").Values, Assert.Empty);
    }

    [Fact]
    public void GetOnlyPropertySetInTheConstructor_GetsTheSqlOfEveryConstruction()
    {
        Assert.Equal(["DELETE FROM ads.pixel"], snapshot.ListSql("PixelAction.ExecuteAsync"));
    }

    [Fact]
    public void FieldWrittenOutsideTheConstructor_IsRecordedAsDynamicSql()
    {
        Assert.Empty(snapshot.ListSql("MutableAction.ExecuteAsync"));
        Assert.True(snapshot.HasDynamicSql("MutableAction.ExecuteAsync"));
    }

    [Fact]
    public void PrivateParameterPassedOnAgain_IsTracedToTheFirstCaller()
    {
        Assert.Equal(["SELECT COUNT(*) FROM ads.pixel"], snapshot.ListSql("ComposedQueries.CountDirect"));
    }

    [Fact]
    public void ParameterMoreThanThreeCallersUp_IsRecordedAsDynamicSql()
    {
        Assert.Empty(snapshot.ListSql("ComposedQueries.DeepRun"));
        Assert.True(snapshot.HasDynamicSql("ComposedQueries.DeepRun"));
    }
}
