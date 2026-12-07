using Shop.EntityFrameworkCore;

namespace Shop.Billing;

public sealed class WalletConfiguration : IEntityTypeConfiguration<Wallet>
{
    public void Configure(EntityTypeBuilder<Wallet> builder) => builder.HasMany(wallet => wallet.Cards).WithOne().HasForeignKey(card => card.HeldBy);
}
