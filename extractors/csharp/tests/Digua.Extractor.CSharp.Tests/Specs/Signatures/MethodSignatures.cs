namespace Digua.Extractor.CSharp.Tests.Specs.Signatures;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "方法的簽章和說明")]
[Trait("Rule", "會列出方法的簽章：修飾字、參數、預設值和回傳型別")]
public sealed class MethodSignatures(ExtractedSnapshot snapshot)
{
    private const string AddTaxId = "TaxCalculator.AddTax(System.Decimal,System.String,System.Int32)";

    [Fact(DisplayName = "加稅方法列出三個參數，精確度預設是 2")]
    public void Signature_ShowsModifiersShortTypeNamesAndDefaults()
    {
        var doc = snapshot.GetSymbolDoc(AddTaxId);

        Assert.Equal("public decimal? AddTax(decimal amount, string region, int precision = 2)", doc.GetProperty("signature").GetString());
    }

    [Fact(DisplayName = "GraphQL 欄位的匿名函式列成 `(object context) => Task<object>`")]
    public void ResolverLambda_HasTheLambdaSignature()
    {
        var doc = snapshot.GetSymbolDoc("ShopQuery.#ctor(Shop.Orders.IOrderRepository)#resolver(orders)");

        Assert.Equal("(object context) => Task<object>", doc.GetProperty("signature").GetString());
    }

    [Fact(DisplayName = "建構子有簽章，沒有回傳值")]
    public void Constructor_HasASignatureButNoReturns()
    {
        var doc = snapshot.GetSymbolDoc("TaxCalculator.#ctor(System.Int32)");

        Assert.Equal("public TaxCalculator(int rate)", doc.GetProperty("signature").GetString());
        Assert.False(doc.TryGetProperty("returns", out _));
    }
}
