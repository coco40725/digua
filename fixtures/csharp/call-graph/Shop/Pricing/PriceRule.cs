namespace Shop.Pricing;

public abstract class PriceRule
{
    public abstract decimal Compute(decimal total);
}
