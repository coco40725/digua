namespace Shop.Shipping;

public sealed record Shipment(int Id, Carrier Carrier, IReadOnlyList<Parcel> Parcels);
