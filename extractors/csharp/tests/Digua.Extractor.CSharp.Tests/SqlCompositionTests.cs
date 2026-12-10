namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class SqlCompositionTests(ExtractedSnapshot snapshot)
{
    [Fact]
    public void StringExtensionThatAppendsToItsReceiver_KeepsTheReceiverAndMarksTheTail()
    {
        Assert.Equal(["SELECT id FROM ads.creative __digua_hole__"], snapshot.ListSql("AdQueries.FindActiveAsync"));
    }

    [Fact]
    public void StringExtensionWithOneReturn_IsFollowedWithItsReceiverBound()
    {
        Assert.Equal(["SELECT id FROM ads.creative LIMIT 10"], snapshot.ListSql("AdQueries.FindFirstAsync"));
    }

    [Fact]
    public void StringExtensionThatRewritesItsReceiver_IsRecordedAsDynamicSql()
    {
        Assert.Empty(snapshot.ListSql("AdQueries.FindRewrittenAsync"));
        Assert.True(snapshot.HasDynamicSql("AdQueries.FindRewrittenAsync"));
    }

    [Fact]
    public void MethodReturningSql_IsFollowedAndItsUnknownPartsBecomePlaceholders()
    {
        var sql = snapshot.ListSql("AdQueries.FindByKindAsync");

        Assert.Equal(["SELECT t.id FROM __digua_hole__ t JOIN ads.layout l ON l.code = t.layout_code WHERE t.id = @Id"], sql);
    }

    [Fact]
    public void SqlWhoseTablePartIsUnknown_IsRecordedAsDynamicSql()
    {
        Assert.Empty(snapshot.ListSql("AdQueries.FindFilteredAsync"));
        Assert.True(snapshot.HasDynamicSql("AdQueries.FindFilteredAsync"));
    }

    [Fact]
    public void PublicStaticFieldNeverAssigned_IsFollowedThroughTheMethodThatBuildsIt()
    {
        var sql = snapshot.ListSql("AdQueries.FindCreativeAsync");

        Assert.Equal(["SELECT __digua_hole__ FROM ads.creative c JOIN ads.layout l ON l.code = c.layout_code WHERE c.id = @Id"], sql);
    }

    [Fact]
    public void PublicStaticFieldAssignedElsewhere_IsRecordedAsDynamicSql()
    {
        Assert.Empty(snapshot.ListSql("AdQueries.FindLayoutsAsync"));
        Assert.True(snapshot.HasDynamicSql("AdQueries.FindLayoutsAsync"));
    }

    [Fact]
    public void TupleDeconstruction_TakesItsElementFromTheReturnedTuple()
    {
        var sql = snapshot.ListSql("AdQueries.FindByCodesAsync");

        Assert.Equal(["SELECT __digua_hole__ FROM ads.creative c JOIN ads.layout l ON l.code = c.layout_code WHERE l.code = @Code__digua_hole__"], sql);
    }

    [Fact]
    public void JoinOverASelect_KeepsOneCopyOfTheTemplate()
    {
        Assert.Equal(["(SELECT id FROM ads.creative WHERE id = __digua_hole__)"], snapshot.ListSql("AdQueries.FindNamesAsync"));
    }

    [Fact]
    public void JoinOverConstantParts_JoinsThemWithTheSeparator()
    {
        Assert.Equal(["SELECT id FROM ads.creative UNION ALL SELECT width FROM ads.layout"], snapshot.ListSql("AdQueries.FindEverythingAsync"));
    }

    [Fact]
    public void LocalOnlyAppendedTo_GetsEveryAppendedPartInOrder()
    {
        Assert.Equal(["SELECT id FROM ads.pixel WHERE enabled = 1 AND owner = @Owner"], snapshot.ListSql("AdQueries.FindPixelsAsync"));
    }

    [Fact]
    public void LocalReplacedByAnotherValue_IsRecordedAsDynamicSql()
    {
        Assert.Empty(snapshot.ListSql("AdQueries.FindPixelsOrArchiveAsync"));
        Assert.True(snapshot.HasDynamicSql("AdQueries.FindPixelsOrArchiveAsync"));
    }

    [Fact]
    public void PrivateHelperParameter_IsResolvedOncePerCaller()
    {
        var sql = snapshot.ListSql("AdQueries.RunAsync");

        Assert.Equal(["SELECT COUNT(*) FROM ads.creative", "SELECT COUNT(*) FROM ads.layout"], sql);
        Assert.False(snapshot.HasDynamicSql("AdQueries.RunAsync"));
    }

    [Fact]
    public void PublicMethodParameter_IsRecordedAsDynamicSql()
    {
        Assert.Empty(snapshot.ListSql("AdQueries.RunSharedAsync"));
        Assert.True(snapshot.HasDynamicSql("AdQueries.RunSharedAsync"));
    }
}
