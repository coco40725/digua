namespace Shop.Stock;

public sealed class StockCounter
{
    private readonly IStockSource source;

    public StockCounter(IStockSource? source = null)
    {
        this.source = source ?? RemoteStockSource.Default;
    }

    public int CountAll(string sku) => source.Count(sku);
}
