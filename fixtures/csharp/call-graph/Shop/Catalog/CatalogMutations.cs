using Shop.HotChocolate;
using Shop.Orders;

namespace Shop.Catalog;

[MutationType]
public static class CatalogMutations
{
    public static Task RenameOrderAsync(int id, OrderService service) => service.UpdateAsync(id);
}
