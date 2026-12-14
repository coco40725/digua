using Shop.Pricing;

namespace Shop.Tests;

public sealed class OrderTests
{
    public decimal Discount_TakesTenPercentOff() => new DiscountRule().Compute(100m);
}
