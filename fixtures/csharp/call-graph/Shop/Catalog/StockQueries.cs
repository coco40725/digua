using Shop.HotChocolate;

namespace Shop.Catalog;

[ExtendObjectType(OperationTypeNames.Query)]
public sealed class StockQueries
{
    public int GetStockLevel(int productId) => productId;
}
