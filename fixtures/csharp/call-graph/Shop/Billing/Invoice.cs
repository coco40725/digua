using Shop.Store;

namespace Shop.Billing;

public sealed class Invoice
{
    public string Number { get; set; } = string.Empty;

    public string Reference { get; set; } = string.Empty;

    public decimal Amount { get; set; }

    public int CustomerRef { get; set; }

    public Customer? Customer { get; set; }

    public DateTime? IssuedAt { get; set; }

    public string? Note { get; set; }

    public string? Memo { get; set; }

    public List<InvoiceLine> Lines { get; set; } = [];
}
