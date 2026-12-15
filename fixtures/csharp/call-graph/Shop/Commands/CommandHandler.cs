namespace Shop.Commands;

public abstract class CommandHandler<TCommand, TResult> : ICommandHandler<TCommand, TResult>
{
    public async Task<TResult> ExecuteAsync(TCommand command)
    {
        Audit(command);

        return await HandleAsync(command);
    }

    protected abstract Task<TResult> HandleAsync(TCommand command);

    private static void Audit(TCommand command) => Console.WriteLine(command);
}
