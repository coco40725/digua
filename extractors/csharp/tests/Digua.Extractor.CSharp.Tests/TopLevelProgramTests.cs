namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class TopLevelProgramTests(ExtractedSnapshot snapshot)
{
    [Fact]
    public void EndpointLambdaInTopLevelStatements_IsAnHttpEntrypoint()
    {
        var entrypoint = snapshot.FindSymbol("Program.GET /ready")!.Value.GetProperty("entrypoint");

        Assert.Equal("GET /ready", entrypoint.GetProperty("route").GetString());
        Assert.True(snapshot.HasEdge("calls", "exact", "#endpoint(GET /ready)", "OrderService.UpdateAsync(System.Int32)"));
    }
}
