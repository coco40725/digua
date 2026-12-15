namespace Shop.Commands;

public interface ICommandHandler<TCommand, TResult>
{
    Task<TResult> ExecuteAsync(TCommand command);
}
