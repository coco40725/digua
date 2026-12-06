namespace Shop.Data;

public sealed class RetryPolicy
{
    public Task ExecuteAsync(Func<Task> action) => action();
}
