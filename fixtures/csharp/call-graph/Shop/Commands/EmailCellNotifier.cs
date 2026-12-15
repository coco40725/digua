namespace Shop.Commands;

public sealed class EmailCellNotifier : ICellNotifier
{
    public void Notify(int instanceId) => Console.WriteLine($"email {instanceId}");
}
