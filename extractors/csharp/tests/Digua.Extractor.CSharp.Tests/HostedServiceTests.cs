namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class HostedServiceTests(ExtractedSnapshot snapshot)
{
    [Fact]
    public void RegisteredBackgroundService_IsAJobThatPointsAtItsRegistration()
    {
        var entrypoint = snapshot.FindSymbol("CellCleanupService.ExecuteAsync")!.Value.GetProperty("entrypoint");

        Assert.Equal("job", entrypoint.GetProperty("kind").GetString());
        Assert.Equal("Shop/Commands/CommandRegistrations.cs", entrypoint.GetProperty("registration").GetProperty("path").GetString());
        Assert.Equal(11, entrypoint.GetProperty("registration").GetProperty("line").GetInt32());
    }

    [Fact]
    public void UnregisteredBackgroundService_IsStillAJobWithoutARegistration()
    {
        var entrypoint = snapshot.FindSymbol("CellAuditService.ExecuteAsync")!.Value.GetProperty("entrypoint");

        Assert.Equal("job", entrypoint.GetProperty("kind").GetString());
        Assert.False(entrypoint.TryGetProperty("registration", out _));
    }
}
