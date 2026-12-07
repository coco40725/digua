namespace Shop.Api.Orders;

public sealed record Order(int Id, int CustomerId, decimal Total);
