using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests.Specs.TableSchema;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "讀出資料表結構")]
[Trait("Rule", "索引會列出名稱、欄位和是不是唯一")]
public sealed class Indexes(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "發票有主鍵、一個自己命名的唯一索引，和一個兩欄的一般索引")]
    public void HasIndex_KeepsTheConfiguredNameAndUniqueness()
    {
        var indexes = ListIndexes(snapshot.FindSchemaTable("billing.invoices")!.Value);

        Assert.Equal(["PK_invoices:Number:True", "ux_invoices_reference:Reference:True", "IX_invoices_CustomerRef_IssuedAt:CustomerRef,IssuedAt:False"], indexes);
    }

    private static List<string> ListIndexes(JsonElement table)
    {
        return table.GetProperty("indexes").EnumerateArray()
            .Select(index => $"{index.GetProperty("name").GetString()}:{string.Join(",", index.GetProperty("columns").EnumerateArray().Select(column => column.GetString()))}:{index.GetProperty("unique").GetBoolean()}")
            .ToList();
    }
}
