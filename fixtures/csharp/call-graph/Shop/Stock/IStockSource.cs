namespace Shop.Stock;

public interface IStockSource
{
    int Count(string sku);
}
