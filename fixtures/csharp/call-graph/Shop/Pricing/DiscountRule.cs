namespace Shop.Pricing;

public sealed class DiscountRule : PriceRule
{
    public override decimal Compute(decimal total) => total * 0.9m;
}
