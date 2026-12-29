using Shop.Stock;

namespace Shop.Tests.Levels;

public static class StockSetup
{
    public static int Warm(string? address)
    {
        if (address != null)
        {
            return new RemoteStockSource().Count(address);
        }

        return 0;
    }
}
