namespace Shop.Commands;

public sealed class SaveCellsHandler : CommandHandler<SaveCellsCommand, string>
{
    protected override Task<string> HandleAsync(SaveCellsCommand command) => Task.FromResult(WriteCells(command));

    private static string WriteCells(SaveCellsCommand command) => $"saved {command.InstanceId}";
}
