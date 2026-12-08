using Shop.HotChocolate;

namespace Shop.Shipping;

[ObjectType<Carrier>]
public static class CarrierNode
{
    public static string GetLabel(Carrier carrier) => carrier.Code;
}
