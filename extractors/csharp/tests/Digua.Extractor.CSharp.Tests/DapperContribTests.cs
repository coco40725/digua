using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class DapperContribTests(ExtractedSnapshot snapshot)
{
    [Fact]
    public void Insert_WritesTheTableNamedByTheAttributeWithoutGeneratedOrComputedColumns()
    {
        var sql = snapshot.ListSql("CreativeStore.CreateAsync");

        Assert.Equal(["INSERT INTO ads.creative (Name, layout_code, EndDate) VALUES (@Name, @LayoutCode, @EndDate)"], sql);
        Assert.Equal("adConnection", snapshot.FindDbAccess("CreativeStore.CreateAsync").GetProperty("connection_hint").GetString());
    }

    [Fact]
    public void InsertOfAListOrArray_UsesTheElementType()
    {
        Assert.Equal(snapshot.ListSql("CreativeStore.CreateAsync"), snapshot.ListSql("CreativeStore.CreateManyAsync"));
        Assert.Equal(snapshot.ListSql("CreativeStore.CreateAsync"), snapshot.ListSql("CreativeStore.CreateBatchAsync"));
    }

    [Fact]
    public void Update_SetsTheWrittenColumnsByKey()
    {
        var sql = snapshot.ListSql("CreativeStore.RenameAsync");

        Assert.Equal(["UPDATE ads.creative SET Name = @Name, layout_code = @LayoutCode, EndDate = @EndDate WHERE Id = @Id"], sql);
    }

    [Fact]
    public void Delete_FiltersByTheExplicitKey()
    {
        Assert.Equal(["DELETE FROM ads.layout WHERE Code = @Code"], snapshot.ListSql("CreativeStore.RemoveLayoutAsync"));
    }

    [Fact]
    public void Get_ReadsOneRowByKey()
    {
        Assert.Equal(["SELECT * FROM ads.creative WHERE Id = @Id"], snapshot.ListSql("CreativeStore.FindAsync"));
    }

    [Fact]
    public void GetAllOfATypeWithoutTableAttribute_UsesThePluralTypeName()
    {
        Assert.Equal(["SELECT * FROM AdNotes"], snapshot.ListSql("CreativeStore.ListNotesAsync"));
    }

    [Fact]
    public void TableAttributeOutsideEfCore_BecomesASchemaTableWithItsMappedColumns()
    {
        var table = snapshot.FindSchemaTable("ads.creative")!.Value;
        var columns = table.GetProperty("columns").EnumerateArray()
            .Select(column => $"{column.GetProperty("name").GetString()}:{column.GetProperty("type").GetString()}:{column.GetProperty("nullable").GetBoolean()}:{(column.TryGetProperty("primary_key", out _) ? "pk" : string.Empty)}")
            .ToList();

        Assert.Equal("entity-attribute", table.GetProperty("source").GetString());
        Assert.Equal("Shop/Ads/CreativeDbModel.cs", table.GetProperty("source_path").GetString());
        Assert.Equal(["Id:int:False:pk", "Name:varchar:False:", "layout_code:varchar:False:", "EndDate:datetime:True:", "UpdatedAt:datetime:False:"], columns);
        Assert.Equal(["PK_creative"], ListIndexNames(table));
    }

    [Fact]
    public void ExplicitKey_IsThePrimaryKeyOfTheSchemaTable()
    {
        var table = snapshot.FindSchemaTable("ads.layout")!.Value;
        var keyColumns = table.GetProperty("columns").EnumerateArray().Where(column => column.TryGetProperty("primary_key", out _)).Select(column => column.GetProperty("name").GetString()).ToList();

        Assert.Equal(["Code"], keyColumns);
    }

    [Fact]
    public void EfCoreEntityWithTableAttribute_StaysAnEfCoreTable()
    {
        var sources = snapshot.Root.GetProperty("schema_tables").EnumerateArray()
            .Where(table => table.GetProperty("name").GetString() == "customer_accounts")
            .Select(table => table.GetProperty("source").GetString())
            .ToList();

        Assert.Equal(["ef-core"], sources);
    }

    [Fact]
    public void ClassWithoutTableAttribute_IsNotASchemaTable()
    {
        Assert.Null(snapshot.FindSchemaTable("AdNotes"));
    }

    private static List<string?> ListIndexNames(JsonElement table)
    {
        return table.GetProperty("indexes").EnumerateArray().Select(index => index.GetProperty("name").GetString()).ToList();
    }
}
