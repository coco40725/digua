namespace Shop.Commands;

public sealed class DiskCellArchive : ICellArchive
{
    public void Archive(int instanceId) => Console.WriteLine($"disk {instanceId}");
}
