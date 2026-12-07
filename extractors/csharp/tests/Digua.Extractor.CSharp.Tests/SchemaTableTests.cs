using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class SchemaTableTests(ExtractedSnapshot snapshot)
{
    [Fact]
    public void ToTableWithASchema_QualifiesTheNameAndPointsAtTheConfiguration()
    {
        var table = snapshot.FindSchemaTable("billing.invoices")!.Value;

        Assert.Equal("ef-core", table.GetProperty("source").GetString());
        Assert.Equal("Shop/Billing/InvoiceConfiguration.cs", table.GetProperty("source_path").GetString());
    }

    [Fact]
    public void Columns_FollowFluentNamesTypesAndNullability()
    {
        var columns = ListColumns(snapshot.FindSchemaTable("billing.invoices")!.Value);

        Assert.Equal(["Number:varchar:False:pk", "Reference:char(12):False:", "amount_due:decimal(12,2):False:", "CustomerRef:int:False:", "IssuedAt:datetime:True:", "Note:varchar:False:", "Memo:varchar:True:"], columns);
    }

    [Fact]
    public void HasIndex_KeepsTheConfiguredNameAndUniqueness()
    {
        var indexes = ListIndexes(snapshot.FindSchemaTable("billing.invoices")!.Value);

        Assert.Equal(["PK_invoices:Number:True", "ux_invoices_reference:Reference:True", "IX_invoices_CustomerRef_IssuedAt:CustomerRef,IssuedAt:False"], indexes);
    }

    [Fact]
    public void HasForeignKey_PointsAtThePrincipalTableKey()
    {
        var foreignKeys = ListForeignKeys(snapshot.FindSchemaTable("billing.invoices")!.Value);

        Assert.Equal(["CustomerRef->customer_accounts(Id)"], foreignKeys);
    }

    [Fact]
    public void CollectionNavigation_AddsTheConventionalForeignKeyOnTheDependent()
    {
        var foreignKeys = ListForeignKeys(snapshot.FindSchemaTable("InvoiceLines")!.Value);

        Assert.Equal(["InvoiceNumber->billing.invoices(Number)"], foreignKeys);
    }

    [Fact]
    public void DataAnnotations_SetKeyColumnNameTypeAndRequiredAndSkipNotMapped()
    {
        var columns = ListColumns(snapshot.FindSchemaTable("GiftCards")!.Value);

        Assert.Equal(["Code:varchar:False:pk", "balance_cents:numeric(18):False:", "Owner:varchar:False:", "HeldBy:int:True:", "IssuedBy:int:True:"], columns);
    }

    [Fact]
    public void HasManyWithHasForeignKey_PutsTheForeignKeyOnTheCollectionElement()
    {
        var foreignKeys = ListForeignKeys(snapshot.FindSchemaTable("GiftCards")!.Value);

        Assert.Contains("HeldBy->Wallet(Id)", foreignKeys);
    }

    [Fact]
    public void ForeignKeyAttribute_NamesTheForeignKeyPropertyOfANavigation()
    {
        var foreignKeys = ListForeignKeys(snapshot.FindSchemaTable("GiftCards")!.Value);

        Assert.Contains("IssuedBy->customer_accounts(Id)", foreignKeys);
    }

    [Fact]
    public void TableExcludedFromMigrations_IsNotListed()
    {
        Assert.Null(snapshot.FindSchemaTable("billing.archived_invoices"));
        Assert.NotNull(snapshot.FindSchemaTable("shop_orders"));
    }

    private static List<string> ListColumns(JsonElement table)
    {
        return table.GetProperty("columns").EnumerateArray()
            .Select(column => $"{column.GetProperty("name").GetString()}:{column.GetProperty("type").GetString()}:{column.GetProperty("nullable").GetBoolean()}:{(column.TryGetProperty("primary_key", out _) ? "pk" : string.Empty)}")
            .ToList();
    }

    private static List<string> ListIndexes(JsonElement table)
    {
        return table.GetProperty("indexes").EnumerateArray()
            .Select(index => $"{index.GetProperty("name").GetString()}:{string.Join(",", index.GetProperty("columns").EnumerateArray().Select(column => column.GetString()))}:{index.GetProperty("unique").GetBoolean()}")
            .ToList();
    }

    private static List<string> ListForeignKeys(JsonElement table)
    {
        return table.GetProperty("foreign_keys").EnumerateArray()
            .Select(foreignKey => $"{string.Join(",", foreignKey.GetProperty("columns").EnumerateArray().Select(column => column.GetString()))}->{foreignKey.GetProperty("table").GetString()}({string.Join(",", foreignKey.GetProperty("references").EnumerateArray().Select(column => column.GetString()))})")
            .ToList();
    }
}
