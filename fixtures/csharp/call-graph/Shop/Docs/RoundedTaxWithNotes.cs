namespace Shop.Docs;

public static class RoundedTaxWithNotes
{
    public static decimal Apply(decimal total) =>
        // business tax
        Math.Round(
            total * 0.05m, /* two digits */
            2);
}
