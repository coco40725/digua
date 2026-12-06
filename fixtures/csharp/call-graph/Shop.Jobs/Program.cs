using Shop.Orders;
using Shop.Pricing;

namespace Shop.Jobs;

public static class Program
{
    public static async Task Main()
    {
        var service = new OrderService(new OrderRepository(), new DiscountRule());

        await service.RecalculateAsync();
        Console.WriteLine("done");
    }
}
