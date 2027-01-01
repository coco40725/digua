namespace Digua.Extractor.CSharp.Tests.Specs.Unresolved;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "讀不到的地方照實寫出來")]
[Trait("Rule", "SQL 還原不出來時，會標成讀不到，不會假裝沒有")]
public sealed class UnresolvedSql(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "SQL 放在欄位裡，別處又改過它")]
    public void ReassignedField_IsRecordedAsDynamicSql()
    {
        var unresolved = snapshot.Root.GetProperty("unresolved").EnumerateArray();

        Assert.Contains(unresolved, entry => entry.GetProperty("reason").GetString() == "dynamic-sql" && entry.GetProperty("from").GetString()!.Contains("FindRefundsAsync", StringComparison.Ordinal));
    }

    [Fact(DisplayName = "公開欄位的 SQL 被另一個檔案換掉")]
    public void PublicStaticFieldAssignedElsewhere_IsRecordedAsDynamicSql()
    {
        Assert.Empty(snapshot.ListSql("AdQueries.FindLayoutsAsync"));
        Assert.True(snapshot.HasDynamicSql("AdQueries.FindLayoutsAsync"));
    }

    [Fact(DisplayName = "物件建立之後還能換 SQL")]
    public void FieldWrittenOutsideTheConstructor_IsRecordedAsDynamicSql()
    {
        Assert.Empty(snapshot.ListSql("MutableAction.ExecuteAsync"));
        Assert.True(snapshot.HasDynamicSql("MutableAction.ExecuteAsync"));
    }

    [Fact(DisplayName = "條件清單交給別的方法加過東西")]
    public void ListPassedToAnotherMethod_IsRecordedAsDynamicSql()
    {
        Assert.Empty(snapshot.ListSql("ComposedQueries.FindWithSharedFiltersAsync"));
        Assert.True(snapshot.HasDynamicSql("ComposedQueries.FindWithSharedFiltersAsync"));
    }

    [Fact(DisplayName = "`StringBuilder` 交給別的方法加過東西")]
    public void StringBuilderPassedToAnotherMethod_IsRecordedAsDynamicSql()
    {
        Assert.Empty(snapshot.ListSql("ComposedQueries.FindBuiltElsewhereAsync"));
        Assert.True(snapshot.HasDynamicSql("ComposedQueries.FindBuiltElsewhereAsync"));
    }

    [Fact(DisplayName = "自訂方法把 SQL 裡的表名換掉")]
    public void StringExtensionThatRewritesItsReceiver_IsRecordedAsDynamicSql()
    {
        Assert.Empty(snapshot.ListSql("AdQueries.FindRewrittenAsync"));
        Assert.True(snapshot.HasDynamicSql("AdQueries.FindRewrittenAsync"));
    }

    [Fact(DisplayName = "只知道後面的 `WHERE`，看不出是哪張表")]
    public void SqlWhoseTablePartIsUnknown_IsRecordedAsDynamicSql()
    {
        Assert.Empty(snapshot.ListSql("ComposedQueries.FindByUnknownSelectAsync"));
        Assert.True(snapshot.HasDynamicSql("ComposedQueries.FindByUnknownSelectAsync"));
    }

    [Fact(DisplayName = "SQL 從公開方法的參數傳進來")]
    public void PublicMethodParameter_IsRecordedAsDynamicSql()
    {
        Assert.Empty(snapshot.ListSql("AdQueries.RunSharedAsync"));
        Assert.True(snapshot.HasDynamicSql("AdQueries.RunSharedAsync"));
    }

    [Fact(DisplayName = "SQL 轉手超過三層才送出")]
    public void ParameterMoreThanThreeCallersUp_IsRecordedAsDynamicSql()
    {
        Assert.Empty(snapshot.ListSql("ComposedQueries.DeepRun"));
        Assert.True(snapshot.HasDynamicSql("ComposedQueries.DeepRun"));
    }
}
