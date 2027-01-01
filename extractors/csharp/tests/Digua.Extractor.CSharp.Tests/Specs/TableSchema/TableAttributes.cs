using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests.Specs.TableSchema;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "讀出資料表結構")]
[Trait("Rule", "沒用 EF Core、但標了 `[Table]` 的類別，也會讀成資料表")]
public sealed class TableAttributes(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "`ads.creative` 列出五個欄位和主鍵，也指出寫在哪個檔案")]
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

    [Fact(DisplayName = "版型表用 `[ExplicitKey]` 標的 `Code` 當主鍵")]
    public void ExplicitKey_IsThePrimaryKeyOfTheSchemaTable()
    {
        var table = snapshot.FindSchemaTable("ads.layout")!.Value;
        var keyColumns = table.GetProperty("columns").EnumerateArray().Where(column => column.TryGetProperty("primary_key", out _)).Select(column => column.GetProperty("name").GetString()).ToList();

        Assert.Equal(["Code"], keyColumns);
    }

    [Fact(DisplayName = "客戶表兩種來源都有時，只列 EF Core 那一份")]
    public void EfCoreEntityWithTableAttribute_StaysAnEfCoreTable()
    {
        var sources = snapshot.Root.GetProperty("schema_tables").EnumerateArray()
            .Where(table => table.GetProperty("name").GetString() == "customer_accounts")
            .Select(table => table.GetProperty("source").GetString())
            .ToList();

        Assert.Equal(["ef-core"], sources);
    }

    [Fact(DisplayName = "沒標 `[Table]` 的筆記類別不會列成資料表")]
    public void ClassWithoutTableAttribute_IsNotASchemaTable()
    {
        Assert.Null(snapshot.FindSchemaTable("AdNotes"));
    }

    private static List<string?> ListIndexNames(JsonElement table)
    {
        return table.GetProperty("indexes").EnumerateArray().Select(index => index.GetProperty("name").GetString()).ToList();
    }
}
