namespace Shop.Pricing;

public static class PriceRuleExtensions
{
    extension(PriceRule rule)
    {
        public decimal ComputeTwice(decimal total) => rule.Compute(rule.Compute(total));
    }

    public static decimal ComputeOnce(PriceRule rule, decimal total) => rule.ComputeTwice(total) / 2;
}

public sealed record PriceQuote(decimal Total);

public interface IPriceSource
{
    decimal Find(string sku);
}

public enum PriceTier
{
    Low,
    High,
}

public delegate decimal PriceAdjuster(decimal total);
