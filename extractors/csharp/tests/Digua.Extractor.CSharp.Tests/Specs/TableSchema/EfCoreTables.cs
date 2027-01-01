using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests.Specs.TableSchema;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "讀出資料表結構")]
[Trait("Rule", "EF Core 的設定會讀成資料表，包括表名、欄位、型別和能不能空白")]
public sealed class EfCoreTables(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "發票表列成 `billing.invoices`，也指出設定寫在哪個檔案")]
    public void ToTableWithASchema_QualifiesTheNameAndPointsAtTheConfiguration()
    {
        var table = snapshot.FindSchemaTable("billing.invoices")!.Value;

        Assert.Equal("ef-core", table.GetProperty("source").GetString());
        Assert.Equal("Shop/Billing/InvoiceConfiguration.cs", table.GetProperty("source_path").GetString());
    }

    [Fact(DisplayName = "金額欄位照設定列成 `amount_due`、`decimal(12,2)`，備註設成必填就列成不能空白")]
    public void Columns_FollowFluentNamesTypesAndNullability()
    {
        var columns = ListColumns(snapshot.FindSchemaTable("billing.invoices")!.Value);

        Assert.Equal(["Number:varchar:False:pk", "Reference:char(12):False:", "amount_due:decimal(12,2):False:", "CustomerRef:int:False:", "IssuedAt:datetime:True:", "Note:varchar:False:", "Memo:varchar:True:"], columns);
    }

    [Fact(DisplayName = "禮物卡的主鍵、欄位名、型別、必填照屬性上的標記，標了 `[NotMapped]` 的不列")]
    public void DataAnnotations_SetKeyColumnNameTypeAndRequiredAndSkipNotMapped()
    {
        var columns = ListColumns(snapshot.FindSchemaTable("GiftCards")!.Value);

        Assert.Equal(["Code:varchar:False:pk", "balance_cents:numeric(18):False:", "Owner:varchar:False:", "HeldBy:int:True:", "IssuedBy:int:True:"], columns);
    }

    private static List<string> ListColumns(JsonElement table)
    {
        return table.GetProperty("columns").EnumerateArray()
            .Select(column => $"{column.GetProperty("name").GetString()}:{column.GetProperty("type").GetString()}:{column.GetProperty("nullable").GetBoolean()}:{(column.TryGetProperty("primary_key", out _) ? "pk" : string.Empty)}")
            .ToList();
    }
}
