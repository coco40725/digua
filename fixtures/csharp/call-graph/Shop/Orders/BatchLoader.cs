namespace Shop.Orders;

public static class BatchLoader
{
    public static Task<object> LoadAsync(Func<int, Task<Order>> loader, int id) => loader(id).ContinueWith(task => (object)task.Result);
}
