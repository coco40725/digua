namespace Shop.Docs;

/// <summary>Computes tax.</summary>
public sealed class TaxCalculator
{
    /// <summary>Creates a calculator.</summary>
    /// <param name="rate">Tax rate in percent.</param>
    public TaxCalculator(int rate)
    {
        Rate = rate;
    }

    public int Rate { get; }

    /// <summary>
    ///   Adds tax to a <see cref="Shop.Pricing.PriceRule"/> result
    ///   for one <paramref name="region"/>.
    /// </summary>
    /// <param name="amount">Net amount.</param>
    /// <param name="region">Region code.</param>
    /// <returns>Gross amount, or <c>null</c> when unknown.</returns>
    public decimal? AddTax(decimal amount, string region, int precision = 2) => amount * Rate / 100m;

    public void Reset()
    {
    }
}
