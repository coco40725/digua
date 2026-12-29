using System.Net.Sockets;

namespace Shop.Stock;

public sealed class RemoteStockSource : IStockSource
{
    public static readonly RemoteStockSource Default = new();

    public int Count(string sku)
    {
        using var client = new TcpClient("stock.local", 9000);

        return client.Available;
    }
}
