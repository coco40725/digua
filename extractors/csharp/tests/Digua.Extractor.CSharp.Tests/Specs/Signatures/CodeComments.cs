using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests.Specs.Signatures;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "方法的簽章和說明")]
[Trait("Rule", "寫在程式註解裡的說明，會帶出摘要、參數和回傳值")]
public sealed class CodeComments(ExtractedSnapshot snapshot)
{
    private const string AddTaxId = "TaxCalculator.AddTax(System.Decimal,System.String,System.Int32)";

    [Fact(DisplayName = "摘要排成一行純文字，參照只留短名稱")]
    public void Summary_IsPlainTextWithWhitespaceCollapsedAndReferencesShortened()
    {
        var doc = snapshot.GetSymbolDoc(AddTaxId);

        Assert.Equal("Adds tax to a PriceRule result for one region.", doc.GetProperty("summary").GetString());
    }

    [Fact(DisplayName = "每個參數列出型別和說明，沒寫說明的留空")]
    public void Params_CarryTypesAndTheirParamDescriptions()
    {
        var parameters = snapshot.GetSymbolDoc(AddTaxId).GetProperty("params").EnumerateArray()
            .Select(parameter => $"{parameter.GetProperty("name").GetString()}:{parameter.GetProperty("type").GetString()}:{ReadOptional(parameter, "description")}")
            .ToList();

        Assert.Equal(["amount:decimal:Net amount.", "region:string:Region code.", "precision:int:"], parameters);
    }

    [Fact(DisplayName = "列出回傳型別和「不知道時是 null」的說明")]
    public void Returns_CarriesTheTypeAndTheReturnsDescription()
    {
        var returns = snapshot.GetSymbolDoc(AddTaxId).GetProperty("returns");

        Assert.Equal("decimal?", returns.GetProperty("type").GetString());
        Assert.Equal("Gross amount, or null when unknown.", returns.GetProperty("description").GetString());
    }

    private static string ReadOptional(JsonElement element, string propertyName)
    {
        return element.TryGetProperty(propertyName, out var value) ? value.GetString()! : string.Empty;
    }
}
