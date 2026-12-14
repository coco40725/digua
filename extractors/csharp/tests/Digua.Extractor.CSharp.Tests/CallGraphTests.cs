namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class CallGraphTests(ExtractedSnapshot snapshot)
{
    [Fact]
    public void InterfaceCall_IsLinkedToItsImplementation()
    {
        Assert.True(snapshot.HasEdge("calls", "exact", "OrderService.UpdateAsync(System.Int32)", "IOrderRepository.SaveAsync(Shop.Orders.Order)"));
        Assert.True(snapshot.HasEdge("implements", "exact", "IOrderRepository.SaveAsync(Shop.Orders.Order)", "OrderRepository.SaveAsync(Shop.Orders.Order)"));
    }

    [Fact]
    public void ClassWithSameMethodNameButNoInterface_IsNotAnImplementation()
    {
        Assert.False(snapshot.HasEdge("implements", "exact", "IOrderRepository.SaveAsync(Shop.Orders.Order)", "ArchiveRepository.SaveAsync(Shop.Orders.Order)"));
    }

    [Fact]
    public void MethodPassedAsArgument_IsADelegateEdge()
    {
        Assert.True(snapshot.HasEdge("calls", "delegate", "#resolver(order)", "IOrderRepository.LoadAsync(System.Int32)"));
    }

    [Fact]
    public void AttributeConstructor_IsNotADelegateEdge()
    {
        Assert.DoesNotContain(snapshot.Edges, edge => edge.GetProperty("to").GetString()!.Contains("HttpPutAttribute", StringComparison.Ordinal));
    }

    [Fact]
    public void OverriddenMethod_IsLinkedToTheOverride()
    {
        Assert.True(snapshot.HasEdge("overrides", "exact", "PriceRule.Compute(System.Decimal)", "DiscountRule.Compute(System.Decimal)"));
    }

    [Fact]
    public void CallIntoAnotherAnalyzedProject_IsKept()
    {
        Assert.True(snapshot.HasEdge("calls", "exact", "Program.Main", "OrderService.RecalculateAsync"));
    }

    [Fact]
    public void CallIntoTheFramework_IsDropped()
    {
        Assert.DoesNotContain(snapshot.Edges, edge => edge.GetProperty("to").GetString()!.Contains("System.Console", StringComparison.Ordinal));
    }

    [Fact]
    public void InterfacePropertyRead_IsLinkedToTheInterfaceAndItsImplementation()
    {
        Assert.True(snapshot.HasEdge("calls", "exact", "ClockAudit.Stamp", "IClock.get_Now"));
        Assert.True(snapshot.HasEdge("implements", "exact", "IClock.get_Now", "SystemClock.get_Now"));
        Assert.True(snapshot.HasEdge("calls", "exact", "SystemClock.get_Now", "SystemClock.Normalize(System.DateTimeOffset)"));
    }

    [Fact]
    public void PropertyAccessAcrossProjects_TracksContractAndCustomBodyAndSkipsAutoProperties()
    {
        Assert.True(snapshot.HasEdge("calls", "exact", "ClockProbe.ReadAcrossProjects(Shop.Time.IClock,Shop.Time.SystemClock,Shop.Time.ClockSettings)", "IClock.get_Now"));
        Assert.True(snapshot.HasEdge("calls", "exact", "ClockProbe.ReadAcrossProjects(Shop.Time.IClock,Shop.Time.SystemClock,Shop.Time.ClockSettings)", "SystemClock.get_Now"));
        Assert.True(snapshot.HasEdge("calls", "exact", "ClockProbe.ReadAcrossProjects(Shop.Time.IClock,Shop.Time.SystemClock,Shop.Time.ClockSettings)", "ClockSettings.set_OffsetMinutes(System.Int32)"));
        Assert.True(snapshot.HasEdge("calls", "exact", "ClockAudit.Stamp", "ClockSettings.get_OffsetMinutes"));
        Assert.False(snapshot.HasEdge("calls", "exact", "ClockProbe.ReadAcrossProjects(Shop.Time.IClock,Shop.Time.SystemClock,Shop.Time.ClockSettings)", "ClockSettings.get_Label"));
        Assert.False(snapshot.HasEdge("calls", "exact", "ClockAudit.Stamp", "ClockSettings.get_Label"));
        Assert.False(snapshot.HasEdge("calls", "exact", "OrderService.UpdateAsync(System.Int32)", "Order.get_Total"));
    }

    [Fact]
    public void DbSetProperty_IsNotDuplicatedAsACallEdge()
    {
        Assert.False(snapshot.HasEdge("calls", "exact", "OrderStore.ListOrders", "ShopDbContext.get_Orders"));
        Assert.DoesNotContain(snapshot.Symbols, symbol => symbol.GetProperty("id").GetString()!.EndsWith("ShopDbContext.get_Orders", StringComparison.Ordinal));
    }

    [Fact]
    public void TestProject_IsAnalyzedLikeAnyOtherProject()
    {
        var projectPaths = snapshot.Root.GetProperty("projects").EnumerateArray().Select(project => project.GetProperty("path").GetString()).ToList();

        Assert.Equal(["Shop.Host/Shop.Host.csproj", "Shop.Jobs/Shop.Jobs.csproj", "Shop.Tests/Shop.Tests.csproj", "Shop/Shop.csproj"], projectPaths);
    }

    [Fact]
    public void TestMethod_IsLinkedToTheCodeItTests()
    {
        Assert.True(snapshot.HasEdge("calls", "exact", "OrderTests.Discount_TakesTenPercentOff", "DiscountRule.Compute(System.Decimal)"));
    }
}
