namespace Shop.Orders;

public sealed class ArchiveRepository
{
    public Task SaveAsync(Order order) => Task.CompletedTask;
}
