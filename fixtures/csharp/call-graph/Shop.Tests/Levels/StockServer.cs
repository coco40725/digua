using Shop.Stock;

namespace Shop.Tests.Levels;

public sealed class StockServer
{
    public StockServer()
    {
        new RemoteStockSource().Count("ready");
    }
}
