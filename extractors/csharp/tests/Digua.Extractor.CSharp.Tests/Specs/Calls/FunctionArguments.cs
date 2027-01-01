namespace Digua.Extractor.CSharp.Tests.Specs.Calls;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出誰呼叫誰")]
[Trait("Rule", "把函式當參數傳出去，也算用到那個函式")]
public sealed class FunctionArguments(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "GraphQL 欄位把讀訂單的方法傳給批次載入，連得到讀訂單")]
    public void MethodPassedAsArgument_IsADelegateEdge()
    {
        Assert.True(snapshot.HasEdge("calls", "delegate", "#resolver(order)", "IOrderRepository.LoadAsync(System.Int32)"));
    }
}
