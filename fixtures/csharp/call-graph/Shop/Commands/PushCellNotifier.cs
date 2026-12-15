namespace Shop.Commands;

public sealed class PushCellNotifier : ICellNotifier
{
    public void Notify(int instanceId) => Console.WriteLine($"push {instanceId}");
}
