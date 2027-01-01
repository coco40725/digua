namespace Digua.Extractor.CSharp.Tests.Specs.Calls;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出誰呼叫誰")]
[Trait("Rule", "介面有好幾個實作時，照正式程式的 DI 註冊決定實際跑哪一個，分不出來就不猜")]
public sealed class RegisteredImplementations(ExtractedSnapshot snapshot)
{
    private const string GenericExecute = "ICommandHandler`2.ExecuteAsync(`0)";
    private const string SaveExecute = "SaveCellsHandler.ExecuteAsync(Shop.Commands.SaveCellsCommand)";

    [Fact(DisplayName = "呼叫泛型的命令介面，接到註冊的儲存處理器，也指出註冊在第 9 行")]
    public void GenericInterfaceCall_RunsTheRegisteredHandlerAndPointsAtTheRegistration()
    {
        var dispatch = snapshot.FindDispatch("CellMutations.SaveAsync(System.Int32)", GenericExecute, SaveExecute);

        Assert.NotNull(dispatch);
        Assert.EndsWith("Commands/CommandRegistrations.cs", dispatch.Value.GetProperty("registration").GetProperty("path").GetString(), StringComparison.Ordinal);
        Assert.Equal(9, dispatch.Value.GetProperty("registration").GetProperty("line").GetInt32());
    }

    [Fact(DisplayName = "通知有推播和信件兩種，正式程式註冊推播，就只接推播；測試專案另外註冊的信件不算")]
    public void InterfaceWithTwoImplementations_RunsTheRegisteredOne()
    {
        Assert.NotNull(snapshot.FindDispatch("CellMutations.Notify(System.Int32)", "ICellNotifier.Notify(System.Int32)", "PushCellNotifier.Notify(System.Int32)"));
        Assert.Null(snapshot.FindDispatch("CellMutations.Notify(System.Int32)", "ICellNotifier.Notify(System.Int32)", "EmailCellNotifier.Notify(System.Int32)"));
    }

    [Fact(DisplayName = "封存有兩種實作、都沒註冊，就不指定跑哪一個")]
    public void InterfaceWithTwoUnregisteredImplementations_HasNoDispatch()
    {
        Assert.DoesNotContain(snapshot.Dispatches, dispatch => dispatch.GetProperty("from").GetString()!.EndsWith("CellMutations.Archive(System.Int32)", StringComparison.Ordinal));
    }

    [Fact(DisplayName = "找到實際執行的處理器之後，原本連到介面的線還在")]
    public void DispatchedCall_KeepsTheStaticEdgeToTheInterface()
    {
        Assert.True(snapshot.HasEdge("calls", "exact", "CellMutations.SaveAsync(System.Int32)", GenericExecute));
    }
}
