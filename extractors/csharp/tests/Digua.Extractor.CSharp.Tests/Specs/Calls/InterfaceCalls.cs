namespace Digua.Extractor.CSharp.Tests.Specs.Calls;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出誰呼叫誰")]
[Trait("Rule", "C# 呼叫介面或基底方法，會接到實作或覆寫它的方法")]
public sealed class InterfaceCalls(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "訂單服務呼叫存檔介面，再接到實作存檔的類別")]
    public void InterfaceCall_IsLinkedToItsImplementation()
    {
        Assert.True(snapshot.HasEdge("calls", "exact", "OrderService.UpdateAsync(System.Int32)", "IOrderRepository.SaveAsync(Shop.Orders.Order)"));
        Assert.True(snapshot.HasEdge("implements", "exact", "IOrderRepository.SaveAsync(Shop.Orders.Order)", "OrderRepository.SaveAsync(Shop.Orders.Order)"));
    }

    [Fact(DisplayName = "封存類別有同名的存檔方法，但沒實作介面，不會被接上")]
    public void ClassWithSameMethodNameButNoInterface_IsNotAnImplementation()
    {
        Assert.False(snapshot.HasEdge("implements", "exact", "IOrderRepository.SaveAsync(Shop.Orders.Order)", "ArchiveRepository.SaveAsync(Shop.Orders.Order)"));
    }

    [Fact(DisplayName = "基底的計價方法接到折扣規則的覆寫")]
    public void OverriddenMethod_IsLinkedToTheOverride()
    {
        Assert.True(snapshot.HasEdge("overrides", "exact", "PriceRule.Compute(System.Decimal)", "DiscountRule.Compute(System.Decimal)"));
    }
}
