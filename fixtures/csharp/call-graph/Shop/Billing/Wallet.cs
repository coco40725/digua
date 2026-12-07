namespace Shop.Billing;

public sealed class Wallet
{
    public int Id { get; set; }

    public List<GiftCard> Cards { get; set; } = [];
}
