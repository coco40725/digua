using Shop.Stock;

namespace Shop.Tests.Levels;

public sealed class FixedStockSource : IStockSource
{
    public int Count(string sku) => 3;
}
