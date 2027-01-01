namespace Shop.Docs;

public static class WholeTax
{
    public static decimal Apply(decimal total) => Math.Round(total * 0.05m, 0);
}
