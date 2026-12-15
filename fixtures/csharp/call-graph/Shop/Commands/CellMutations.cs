namespace Shop.Commands;

public sealed class CellMutations(ICommandHandler<SaveCellsCommand, string> saveHandler, ICellNotifier notifier, ICellArchive archive)
{
    public Task<string> SaveAsync(int instanceId) => saveHandler.ExecuteAsync(new SaveCellsCommand(instanceId));

    public void Notify(int instanceId) => notifier.Notify(instanceId);

    public void Archive(int instanceId) => archive.Archive(instanceId);
}
