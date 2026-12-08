using Shop.HotChocolate;

namespace Shop.Shipping;

[ExtendObjectType(OperationTypeNames.Query)]
public sealed class ShipmentQueries
{
    public Task<IReadOnlyList<Shipment>> GetShipmentsAsync() => Task.FromResult<IReadOnlyList<Shipment>>([]);
}
