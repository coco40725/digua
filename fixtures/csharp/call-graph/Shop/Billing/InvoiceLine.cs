namespace Shop.Billing;

public sealed class InvoiceLine
{
    public int Id { get; set; }

    public string InvoiceNumber { get; set; } = string.Empty;

    public int Quantity { get; set; }
}
