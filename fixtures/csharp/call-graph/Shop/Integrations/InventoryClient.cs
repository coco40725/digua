using Grpc.Core;

namespace Shop.Integrations;

public class InventoryClient : ClientBase<InventoryClient>
{
    public virtual Task<int> ReserveAsync(int sku) => Task.FromResult(sku);
}
