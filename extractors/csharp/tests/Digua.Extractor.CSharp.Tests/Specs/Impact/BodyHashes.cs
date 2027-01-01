namespace Digua.Extractor.CSharp.Tests.Specs.Impact;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "追出改動影響到哪裡")]
[Trait("Rule", "C# 只改空白或註解不算改動，改到內容才算")]
public sealed class BodyHashes(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "算稅額的方法多了換行和註解，判定沒改；位數從 2 改成 0，判定有改")]
    public void CommentsAndLineBreaks_DoNotChangeTheHash()
    {
        var original = ReadHash("RoundedTax.Apply");

        Assert.Equal(original, ReadHash("RoundedTaxWithNotes.Apply"));
        Assert.NotEqual(original, ReadHash("WholeTax.Apply"));
    }

    private string? ReadHash(string name) => snapshot.FindSymbol(name)!.Value.GetProperty("body_hash").GetString();
}
