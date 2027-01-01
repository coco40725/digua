namespace Digua.Extractor.CSharp.Tests.Specs.Calls;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出誰呼叫誰")]
[Trait("Rule", "C# 讀寫有自訂內容的屬性也算呼叫，單純存值的屬性不算")]
public sealed class CustomProperties(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "讀時鐘介面的現在時間，接到系統時鐘，再接到它用的換算方法")]
    public void InterfacePropertyRead_IsLinkedToTheInterfaceAndItsImplementation()
    {
        Assert.True(snapshot.HasEdge("calls", "exact", "ClockAudit.Stamp", "IClock.get_Now"));
        Assert.True(snapshot.HasEdge("implements", "exact", "IClock.get_Now", "SystemClock.get_Now"));
        Assert.True(snapshot.HasEdge("calls", "exact", "SystemClock.get_Now", "SystemClock.Normalize(System.DateTimeOffset)"));
    }

    [Fact(DisplayName = "從別的專案讀時間、改時差都有連線；單純存值的標籤和訂單總額沒有")]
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
}
