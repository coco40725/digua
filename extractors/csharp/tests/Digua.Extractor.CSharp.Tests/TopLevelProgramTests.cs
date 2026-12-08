using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class TopLevelProgramTests(ExtractedSnapshot snapshot)
{
    private const string TopLevelMainId = "Program.{Main}$(System.String[])";

    [Fact]
    public void TopLevelStatements_AreAMainEntrypointNamedAfterTheAssembly()
    {
        var entrypoint = FindTopLevelMain().GetProperty("entrypoint");

        Assert.Equal("main", entrypoint.GetProperty("kind").GetString());
        Assert.Equal("Shop.Host", entrypoint.GetProperty("route").GetString());
    }

    [Fact]
    public void TopLevelStatements_ReadAsProgramMain()
    {
        Assert.Equal("Program.Main", FindTopLevelMain().GetProperty("name").GetString());
    }

    [Fact]
    public void CallsInTopLevelStatements_StartFromTheTopLevelMain()
    {
        Assert.True(snapshot.HasEdge("calls", "exact", TopLevelMainId, "OrderService.RecalculateAsync"));
    }

    [Fact]
    public void TypeDeclaredAfterTopLevelStatements_KeepsItsOwnCalls()
    {
        Assert.True(snapshot.HasEdge("calls", "exact", "Warmup.WarmAsync(Shop.Orders.OrderService)", "OrderService.FindAsync(System.Int32)"));
        Assert.False(snapshot.HasEdge("calls", "exact", TopLevelMainId, "OrderService.FindAsync(System.Int32)"));
    }

    [Fact]
    public void EndpointLambdaInTopLevelStatements_IsAnHttpEntrypoint()
    {
        var entrypoint = snapshot.FindSymbol("Program.GET /ready")!.Value.GetProperty("entrypoint");

        Assert.Equal("GET /ready", entrypoint.GetProperty("route").GetString());
        Assert.True(snapshot.HasEdge("calls", "exact", "#endpoint(GET /ready)", "OrderService.UpdateAsync(System.Int32)"));
    }

    private JsonElement FindTopLevelMain()
    {
        return snapshot.Symbols.Single(symbol => symbol.GetProperty("id").GetString()!.EndsWith(TopLevelMainId, StringComparison.Ordinal));
    }
}
