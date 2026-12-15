namespace Shop.Commands;

public sealed class CorrectCellHandler : CommandHandler<CorrectCellCommand, string>
{
    protected override Task<string> HandleAsync(CorrectCellCommand command) => Task.FromResult($"corrected {command.InstanceId}");
}
