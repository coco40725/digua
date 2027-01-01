namespace Digua.Extractor.CSharp.Tests.Specs.Signatures;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "方法的簽章和說明")]
[Trait("Rule", "沒寫說明的方法，還是有簽章")]
public sealed class UndocumentedMethods(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "沒寫說明也沒有回傳值的重設方法，只列簽章")]
    public void VoidMethodWithoutXmlDoc_HasOnlyASignature()
    {
        var doc = snapshot.GetSymbolDoc("TaxCalculator.Reset");

        Assert.Equal(["signature"], doc.EnumerateObject().Select(field => field.Name).ToList());
    }
}
