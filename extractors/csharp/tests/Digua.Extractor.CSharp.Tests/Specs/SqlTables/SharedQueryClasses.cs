namespace Digua.Extractor.CSharp.Tests.Specs.SqlTables;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "從 SQL 找出讀寫哪張表")]
[Trait("Rule", "共用的查詢類別會記下每句 SQL 是哪個類別傳的；物件有流到外面就不記")]
public sealed class SharedQueryClasses(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "機台和厚度各傳一句給共用清單，兩句各自標出是誰傳的")]
    public void SqlPassedToAPrivatelyHeldObject_NamesTheClassHoldingIt()
    {
        var holders = snapshot.MapSqlHolders("CodeList.LoadAsync");

        Assert.Equal(["cs:Shop:T:Shop.Ads.MachineCodes"], holders["SELECT code FROM ads.machine"]);
        Assert.Equal(["cs:Shop:T:Shop.Ads.ThicknessCodes"], holders["SELECT code FROM ads.thickness"]);
    }

    [Fact(DisplayName = "清單物件被交給別人用時，不標是誰傳的")]
    public void SqlPassedToAnObjectHandedOut_NamesNoHolder()
    {
        Assert.Empty(snapshot.MapSqlHolders("CodeList.LoadAsync")["SELECT code FROM ads.shared"]);
        Assert.All(snapshot.MapSqlHolders("CreativeAction.ExecuteAsync").Values, Assert.Empty);
    }
}
