namespace Shop.Catalog;

public sealed class OrderLabels
{
    public static string Describe(int id) => $"order {id}";

    public Task<decimal> GetTotalAsync(int id) => Task.FromResult((decimal)id);
}
