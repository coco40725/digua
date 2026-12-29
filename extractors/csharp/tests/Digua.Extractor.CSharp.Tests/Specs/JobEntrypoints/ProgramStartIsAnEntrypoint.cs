using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests.Specs.JobEntrypoints;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出排程和程式進入點")]
[Trait("Rule", "程式開始執行的地方列成進入點，有沒有寫 Main 都一樣")]
public sealed class ProgramStartIsAnEntrypoint(ExtractedSnapshot snapshot)
{
    private const string TopLevelMainId = "Program.{Main}$(System.String[])";

    [Fact(DisplayName = "有寫 Main 方法：Main 列成進入點")]
    public void StaticMain_IsAnEntrypoint()
    {
        var entrypoint = snapshot.FindSymbol("Program.Main")!.Value.GetProperty("entrypoint");

        Assert.Equal("main", entrypoint.GetProperty("kind").GetString());
    }

    [Fact(DisplayName = "沒寫 Main、程式直接寫在檔案最外層：也列成進入點，用專案的名字")]
    public void TopLevelStatements_AreAMainEntrypointNamedAfterTheAssembly()
    {
        var entrypoint = FindTopLevelMain().GetProperty("entrypoint");

        Assert.Equal("main", entrypoint.GetProperty("kind").GetString());
        Assert.Equal("Shop.Host", entrypoint.GetProperty("route").GetString());
    }

    [Fact(DisplayName = "寫在檔案最外層的程式：方法名稱顯示成 Program.Main")]
    public void TopLevelStatements_ReadAsProgramMain()
    {
        Assert.Equal("Program.Main", FindTopLevelMain().GetProperty("name").GetString());
    }

    [Fact(DisplayName = "寫在檔案最外層的程式呼叫了訂單服務：這個呼叫從進入點出發")]
    public void CallsInTopLevelStatements_StartFromTheTopLevelMain()
    {
        Assert.True(snapshot.HasEdge("calls", "exact", TopLevelMainId, "OrderService.RecalculateAsync"));
    }

    [Fact(DisplayName = "同一個檔案後面還宣告了別的類別：它的呼叫算它自己的，不算進入點的")]
    public void TypeDeclaredAfterTopLevelStatements_KeepsItsOwnCalls()
    {
        Assert.True(snapshot.HasEdge("calls", "exact", "Warmup.WarmAsync(Shop.Orders.OrderService)", "OrderService.FindAsync(System.Int32)"));
        Assert.False(snapshot.HasEdge("calls", "exact", TopLevelMainId, "OrderService.FindAsync(System.Int32)"));
    }

    private JsonElement FindTopLevelMain()
    {
        return snapshot.Symbols.Single(symbol => symbol.GetProperty("id").GetString()!.EndsWith(TopLevelMainId, StringComparison.Ordinal));
    }
}
