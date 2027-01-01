namespace Digua.Extractor.CSharp.Tests.Specs.TableSchema;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "讀出資料表結構")]
[Trait("Rule", "不歸 EF Core 管理結構的表不列")]
public sealed class UnmanagedTables(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "封存發票設定成不進 migration，清單裡沒有它")]
    public void TableExcludedFromMigrations_IsNotListed()
    {
        Assert.Null(snapshot.FindSchemaTable("billing.archived_invoices"));
        Assert.NotNull(snapshot.FindSchemaTable("shop_orders"));
    }
}
