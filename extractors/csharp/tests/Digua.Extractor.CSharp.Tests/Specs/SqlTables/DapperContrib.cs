namespace Digua.Extractor.CSharp.Tests.Specs.SqlTables;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "從 SQL 找出讀寫哪張表")]
[Trait("Rule", "用 Dapper.Contrib 存取資料，會換成它實際送出的 SQL")]
public sealed class DapperContrib(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "新增一筆記成寫入 `ads.creative`，自動編號和計算欄位不列")]
    public void Insert_WritesTheTableNamedByTheAttributeWithoutGeneratedOrComputedColumns()
    {
        var sql = snapshot.ListSql("CreativeStore.CreateAsync");

        Assert.Equal(["INSERT INTO ads.creative (Name, layout_code, EndDate) VALUES (@Name, @LayoutCode, @EndDate)"], sql);
        Assert.Equal("adConnection", snapshot.FindDbAccess("CreativeStore.CreateAsync").GetProperty("connection_hint").GetString());
    }

    [Fact(DisplayName = "一次新增整個清單或陣列，跟新增一筆記成同一句")]
    public void InsertOfAListOrArray_UsesTheElementType()
    {
        Assert.Equal(snapshot.ListSql("CreativeStore.CreateAsync"), snapshot.ListSql("CreativeStore.CreateManyAsync"));
        Assert.Equal(snapshot.ListSql("CreativeStore.CreateAsync"), snapshot.ListSql("CreativeStore.CreateBatchAsync"));
    }

    [Fact(DisplayName = "更新時列出三個寫入的欄位，用主鍵找資料")]
    public void Update_SetsTheWrittenColumnsByKey()
    {
        var sql = snapshot.ListSql("CreativeStore.RenameAsync");

        Assert.Equal(["UPDATE ads.creative SET Name = @Name, layout_code = @LayoutCode, EndDate = @EndDate WHERE Id = @Id"], sql);
    }

    [Fact(DisplayName = "刪除版型時，用自己指定的主鍵 `Code` 找資料")]
    public void Delete_FiltersByTheExplicitKey()
    {
        Assert.Equal(["DELETE FROM ads.layout WHERE Code = @Code"], snapshot.ListSql("CreativeStore.RemoveLayoutAsync"));
    }

    [Fact(DisplayName = "讀一筆記成用主鍵查 `ads.creative`")]
    public void Get_ReadsOneRowByKey()
    {
        Assert.Equal(["SELECT * FROM ads.creative WHERE Id = @Id"], snapshot.ListSql("CreativeStore.FindAsync"));
    }

    [Fact(DisplayName = "類別沒寫表名時，用類別名加 s，記成 `AdNotes`")]
    public void GetAllOfATypeWithoutTableAttribute_UsesThePluralTypeName()
    {
        Assert.Equal(["SELECT * FROM AdNotes"], snapshot.ListSql("CreativeStore.ListNotesAsync"));
    }
}
