using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests.Specs.TableSchema;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "讀出資料表結構")]
[Trait("Rule", "外鍵會列出指到哪張表的哪一欄，沒寫明的照 EF Core 慣例補上")]
public sealed class ForeignKeys(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "發票的客戶欄位指到 `customer_accounts` 的 `Id`")]
    public void HasForeignKey_PointsAtThePrincipalTableKey()
    {
        var foreignKeys = ListForeignKeys(snapshot.FindSchemaTable("billing.invoices")!.Value);

        Assert.Equal(["CustomerRef->customer_accounts(Id)"], foreignKeys);
    }

    [Fact(DisplayName = "發票明細沒寫外鍵設定，照慣例指回發票的 `Number`")]
    public void CollectionNavigation_AddsTheConventionalForeignKeyOnTheDependent()
    {
        var foreignKeys = ListForeignKeys(snapshot.FindSchemaTable("InvoiceLines")!.Value);

        Assert.Equal(["InvoiceNumber->billing.invoices(Number)"], foreignKeys);
    }

    [Fact(DisplayName = "錢包有很多禮物卡，外鍵列在禮物卡那邊")]
    public void HasManyWithHasForeignKey_PutsTheForeignKeyOnTheCollectionElement()
    {
        var foreignKeys = ListForeignKeys(snapshot.FindSchemaTable("GiftCards")!.Value);

        Assert.Contains("HeldBy->Wallet(Id)", foreignKeys);
    }

    [Fact(DisplayName = "禮物卡用 `[ForeignKey]` 指定發行客戶，列成指到 `customer_accounts`")]
    public void ForeignKeyAttribute_NamesTheForeignKeyPropertyOfANavigation()
    {
        var foreignKeys = ListForeignKeys(snapshot.FindSchemaTable("GiftCards")!.Value);

        Assert.Contains("IssuedBy->customer_accounts(Id)", foreignKeys);
    }

    private static List<string> ListForeignKeys(JsonElement table)
    {
        return table.GetProperty("foreign_keys").EnumerateArray()
            .Select(foreignKey => $"{string.Join(",", foreignKey.GetProperty("columns").EnumerateArray().Select(column => column.GetString()))}->{foreignKey.GetProperty("table").GetString()}({string.Join(",", foreignKey.GetProperty("references").EnumerateArray().Select(column => column.GetString()))})")
            .ToList();
    }
}
