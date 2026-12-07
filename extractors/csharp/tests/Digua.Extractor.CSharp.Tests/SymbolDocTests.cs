using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class SymbolDocTests(ExtractedSnapshot snapshot)
{
    private const string AddTaxId = "TaxCalculator.AddTax(System.Decimal,System.String,System.Int32)";

    [Fact]
    public void Summary_IsPlainTextWithWhitespaceCollapsedAndReferencesShortened()
    {
        var doc = snapshot.GetSymbolDoc(AddTaxId);

        Assert.Equal("Adds tax to a PriceRule result for one region.", doc.GetProperty("summary").GetString());
    }

    [Fact]
    public void Signature_ShowsModifiersShortTypeNamesAndDefaults()
    {
        var doc = snapshot.GetSymbolDoc(AddTaxId);

        Assert.Equal("public decimal? AddTax(decimal amount, string region, int precision = 2)", doc.GetProperty("signature").GetString());
    }

    [Fact]
    public void Params_CarryTypesAndTheirParamDescriptions()
    {
        var parameters = snapshot.GetSymbolDoc(AddTaxId).GetProperty("params").EnumerateArray()
            .Select(parameter => $"{parameter.GetProperty("name").GetString()}:{parameter.GetProperty("type").GetString()}:{ReadOptional(parameter, "description")}")
            .ToList();

        Assert.Equal(["amount:decimal:Net amount.", "region:string:Region code.", "precision:int:"], parameters);
    }

    [Fact]
    public void Returns_CarriesTheTypeAndTheReturnsDescription()
    {
        var returns = snapshot.GetSymbolDoc(AddTaxId).GetProperty("returns");

        Assert.Equal("decimal?", returns.GetProperty("type").GetString());
        Assert.Equal("Gross amount, or null when unknown.", returns.GetProperty("description").GetString());
    }

    [Fact]
    public void Constructor_HasASignatureButNoReturns()
    {
        var doc = snapshot.GetSymbolDoc("TaxCalculator.#ctor(System.Int32)");

        Assert.Equal("public TaxCalculator(int rate)", doc.GetProperty("signature").GetString());
        Assert.False(doc.TryGetProperty("returns", out _));
    }

    [Fact]
    public void VoidMethodWithoutXmlDoc_HasOnlyASignature()
    {
        var doc = snapshot.GetSymbolDoc("TaxCalculator.Reset");

        Assert.Equal(["signature"], doc.EnumerateObject().Select(field => field.Name).ToList());
    }

    [Fact]
    public void ResolverLambda_HasTheLambdaSignature()
    {
        var doc = snapshot.GetSymbolDoc("ShopQuery.#ctor(Shop.Orders.IOrderRepository)#resolver(orders)");

        Assert.Equal("(object context) => Task<object>", doc.GetProperty("signature").GetString());
    }

    private static string ReadOptional(JsonElement element, string propertyName)
    {
        return element.TryGetProperty(propertyName, out var value) ? value.GetString()! : string.Empty;
    }
}
