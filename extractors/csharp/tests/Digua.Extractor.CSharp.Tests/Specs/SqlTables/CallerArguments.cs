namespace Digua.Extractor.CSharp.Tests.Specs.SqlTables;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "從 SQL 找出讀寫哪張表")]
[Trait("Rule", "SQL 由呼叫的人傳進來時，會往上找到每個呼叫的人傳了什麼")]
public sealed class CallerArguments(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "兩個方法共用一個 private 查詢方法，兩句 SQL 都記")]
    public void PrivateHelperParameter_IsResolvedOncePerCaller()
    {
        var sql = snapshot.ListSql("AdQueries.RunAsync");

        Assert.Equal(["SELECT COUNT(*) FROM ads.creative", "SELECT COUNT(*) FROM ads.layout"], sql);
        Assert.False(snapshot.HasDynamicSql("AdQueries.RunAsync"));
    }

    [Fact(DisplayName = "SQL 轉手兩次才送出，找得到最早寫的那一句")]
    public void PrivateParameterPassedOnAgain_IsTracedToTheFirstCaller()
    {
        Assert.Equal(["SELECT COUNT(*) FROM ads.pixel"], snapshot.ListSql("ComposedQueries.CountDirect"));
    }

    [Fact(DisplayName = "建立物件時傳 SQL 的有三處，三句都記")]
    public void ReadonlyFieldSetInTheConstructor_GetsTheSqlOfEveryConstruction()
    {
        var sql = snapshot.ListSql("CreativeAction.ExecuteAsync");

        Assert.Equal(["DELETE FROM ads.creative_archive", "UPDATE ads.creative SET live = 0", "UPDATE ads.creative SET live = 1"], sql);
        Assert.False(snapshot.HasDynamicSql("CreativeAction.ExecuteAsync"));
    }

    [Fact(DisplayName = "SQL 存在唯讀屬性裡，照樣找得到")]
    public void GetOnlyPropertySetInTheConstructor_GetsTheSqlOfEveryConstruction()
    {
        Assert.Equal(["DELETE FROM ads.pixel"], snapshot.ListSql("PixelAction.ExecuteAsync"));
    }
}
