namespace Digua.Extractor.CSharp.Tests.Specs.Calls;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出誰呼叫誰")]
[Trait("Rule", "呼叫 DataLoader，會接到真正查資料的批次方法")]
public sealed class DataLoaders(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "「上一筆訂單」呼叫載入器，接到載入器的批次方法")]
    public void DataLoaderLoad_ReachesTheOverriddenBatchMethod()
    {
        Assert.True(snapshot.HasEdge("calls", "delegate", "OrderNode.GetPreviousAsync(Shop.Orders.Order,Shop.Catalog.OrderByIdDataLoader)", "OrderByIdDataLoader.LoadBatchAsync(System.Collections.Generic.IReadOnlyList{System.Int32})"));
    }

    [Fact(DisplayName = "「下一筆訂單」用自動產生的載入器介面，接到標了 `[DataLoader]` 的方法")]
    public void GeneratedDataLoaderInterface_ReachesTheAttributedMethod()
    {
        Assert.True(snapshot.HasEdge("calls", "delegate", "OrderNode.GetNextAsync(Shop.Orders.Order,Shop.Catalog.IOrderByNumberDataLoader)", "OrderLoaders.GetOrderByNumberAsync(System.Collections.Generic.IReadOnlyList{System.Int32},Shop.Orders.IOrderRepository)"));
    }
}
