namespace Digua.Extractor.CSharp.Tests.Specs.JobEntrypoints;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出排程和程式進入點")]
[Trait("Rule", "背景服務列成排程；程式裡有註冊它的話，寫出是哪一行")]
public sealed class BackgroundServiceIsAJob(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "用 AddHostedService 註冊過：列成排程，寫出註冊在哪個檔案的第幾行")]
    public void RegisteredBackgroundService_IsAJobThatPointsAtItsRegistration()
    {
        var entrypoint = snapshot.FindSymbol("CellCleanupService.ExecuteAsync")!.Value.GetProperty("entrypoint");

        Assert.Equal("job", entrypoint.GetProperty("kind").GetString());
        Assert.Equal("Shop/Commands/CommandRegistrations.cs", entrypoint.GetProperty("registration").GetProperty("path").GetString());
        Assert.Equal(11, entrypoint.GetProperty("registration").GetProperty("line").GetInt32());
    }

    [Fact(DisplayName = "沒有註冊：照樣列成排程，不寫註冊位置")]
    public void UnregisteredBackgroundService_IsStillAJobWithoutARegistration()
    {
        var entrypoint = snapshot.FindSymbol("CellAuditService.ExecuteAsync")!.Value.GetProperty("entrypoint");

        Assert.Equal("job", entrypoint.GetProperty("kind").GetString());
        Assert.False(entrypoint.TryGetProperty("registration", out _));
    }
}
