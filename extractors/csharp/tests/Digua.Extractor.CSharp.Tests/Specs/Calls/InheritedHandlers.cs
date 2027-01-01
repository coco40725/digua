namespace Digua.Extractor.CSharp.Tests.Specs.Calls;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出誰呼叫誰")]
[Trait("Rule", "處理器繼承來的共用流程，會接到它自己覆寫的步驟")]
public sealed class InheritedHandlers(ExtractedSnapshot snapshot)
{
    private const string SaveExecute = "SaveCellsHandler.ExecuteAsync(Shop.Commands.SaveCellsCommand)";

    [Fact(DisplayName = "儲存處理器沿用基底的執行流程，只接到自己的處理步驟，不會接到更正處理器的")]
    public void InheritedTemplate_IsAMemberOfTheConcreteHandlerThatRunsItsOwnOverride()
    {
        Assert.Contains(snapshot.Symbols, symbol => symbol.GetProperty("id").GetString()!.EndsWith(SaveExecute, StringComparison.Ordinal) && symbol.GetProperty("name").GetString() == "SaveCellsHandler.ExecuteAsync");
        Assert.NotNull(snapshot.FindDispatch(SaveExecute, "CommandHandler`2.HandleAsync(`0)", "SaveCellsHandler.HandleAsync(Shop.Commands.SaveCellsCommand)"));
        Assert.Null(snapshot.FindDispatch(SaveExecute, "CommandHandler`2.HandleAsync(`0)", "CorrectCellHandler.HandleAsync(Shop.Commands.CorrectCellCommand)"));
    }
}
