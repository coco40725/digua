namespace Shop.Commands;

public sealed class CloudCellArchive : ICellArchive
{
    public void Archive(int instanceId) => Console.WriteLine($"cloud {instanceId}");
}
