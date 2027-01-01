namespace Digua.Extractor.CSharp.Tests.Specs.Calls;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出誰呼叫誰")]
[Trait("Rule", "一般的呼叫會連到被呼叫的程式，包括別的專案；框架自己的方法不列")]
public sealed class DirectCalls(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "排程程式呼叫另一個專案的重算訂單，有連線")]
    public void CallIntoAnotherAnalyzedProject_IsKept()
    {
        Assert.True(snapshot.HasEdge("calls", "exact", "Program.Main", "OrderService.RecalculateAsync"));
    }

    [Fact(DisplayName = "呼叫 `Console.WriteLine` 不會出現連線")]
    public void CallIntoTheFramework_IsDropped()
    {
        Assert.DoesNotContain(snapshot.Edges, edge => edge.GetProperty("to").GetString()!.Contains("System.Console", StringComparison.Ordinal));
    }

    [Fact(DisplayName = "方法上標的 `[HttpPut]` 不算呼叫")]
    public void AttributeConstructor_IsNotADelegateEdge()
    {
        Assert.DoesNotContain(snapshot.Edges, edge => edge.GetProperty("to").GetString()!.Contains("HttpPutAttribute", StringComparison.Ordinal));
    }
}
