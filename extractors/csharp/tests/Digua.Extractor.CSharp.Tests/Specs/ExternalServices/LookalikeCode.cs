namespace Digua.Extractor.CSharp.Tests.Specs.ExternalServices;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出外部服務")]
[Trait("Rule", "名稱剛好相同的自家程式，不會當成外部服務")]
public sealed class LookalikeCode(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "本機查詢類別也有 `GetAsync`，不算")]
    public void GetAsyncOnAnOrdinaryClass_IsNotAnExternalCall()
    {
        Assert.Empty(snapshot.ListExternalCalls("OrderNotifier.LookUpAsync"));
    }

    [Fact(DisplayName = "自己寫的搜尋類別也有 `SearchAsync`，不算")]
    public void SearchAsyncOnAnOrdinaryClass_IsNotAnExternalCall()
    {
        Assert.Empty(snapshot.ListExternalCalls("OrderSearch.FindLocalAsync"));
    }
}
