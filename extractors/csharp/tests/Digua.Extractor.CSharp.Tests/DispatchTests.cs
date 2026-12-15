namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class DispatchTests(ExtractedSnapshot snapshot)
{
    private const string GenericExecute = "ICommandHandler`2.ExecuteAsync(`0)";
    private const string SaveExecute = "SaveCellsHandler.ExecuteAsync(Shop.Commands.SaveCellsCommand)";

    [Fact]
    public void GenericInterfaceCall_RunsTheRegisteredHandlerAndPointsAtTheRegistration()
    {
        var dispatch = snapshot.FindDispatch("CellMutations.SaveAsync(System.Int32)", GenericExecute, SaveExecute);

        Assert.NotNull(dispatch);
        Assert.EndsWith("Commands/CommandRegistrations.cs", dispatch.Value.GetProperty("registration").GetProperty("path").GetString(), StringComparison.Ordinal);
        Assert.Equal(9, dispatch.Value.GetProperty("registration").GetProperty("line").GetInt32());
    }

    [Fact]
    public void InheritedTemplate_IsAMemberOfTheConcreteHandlerThatRunsItsOwnOverride()
    {
        Assert.Contains(snapshot.Symbols, symbol => symbol.GetProperty("id").GetString()!.EndsWith(SaveExecute, StringComparison.Ordinal) && symbol.GetProperty("name").GetString() == "SaveCellsHandler.ExecuteAsync");
        Assert.NotNull(snapshot.FindDispatch(SaveExecute, "CommandHandler`2.HandleAsync(`0)", "SaveCellsHandler.HandleAsync(Shop.Commands.SaveCellsCommand)"));
        Assert.Null(snapshot.FindDispatch(SaveExecute, "CommandHandler`2.HandleAsync(`0)", "CorrectCellHandler.HandleAsync(Shop.Commands.CorrectCellCommand)"));
    }

    [Fact]
    public void InterfaceWithTwoImplementations_RunsTheRegisteredOne()
    {
        Assert.NotNull(snapshot.FindDispatch("CellMutations.Notify(System.Int32)", "ICellNotifier.Notify(System.Int32)", "PushCellNotifier.Notify(System.Int32)"));
        Assert.Null(snapshot.FindDispatch("CellMutations.Notify(System.Int32)", "ICellNotifier.Notify(System.Int32)", "EmailCellNotifier.Notify(System.Int32)"));
    }

    [Fact]
    public void InterfaceWithTwoUnregisteredImplementations_HasNoDispatch()
    {
        Assert.DoesNotContain(snapshot.Dispatches, dispatch => dispatch.GetProperty("from").GetString()!.EndsWith("CellMutations.Archive(System.Int32)", StringComparison.Ordinal));
    }

    [Fact]
    public void DispatchedCall_KeepsTheStaticEdgeToTheInterface()
    {
        Assert.True(snapshot.HasEdge("calls", "exact", "CellMutations.SaveAsync(System.Int32)", GenericExecute));
    }
}
