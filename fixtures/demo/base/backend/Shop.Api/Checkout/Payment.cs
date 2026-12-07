namespace Shop.Api.Checkout;

/// <summary>一筆付款紀錄，對應 shop.payments。</summary>
public sealed class Payment
{
    public long Id { get; set; }

    public long OrderId { get; set; }

    public decimal Amount { get; set; }

    public DateTime? PaidAt { get; set; }
}
