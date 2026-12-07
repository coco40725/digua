using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Shop.Api.Orders;

namespace Shop.Api.Checkout;

/// <summary>Payment 的 EF Core 對應：shop.payments，依 order_id 建索引，外鍵指向 shop.orders。</summary>
public sealed class PaymentConfiguration : IEntityTypeConfiguration<Payment>
{
    public void Configure(EntityTypeBuilder<Payment> builder)
    {
        builder.ToTable("payments", "shop");
        builder.HasKey(payment => payment.Id);
        builder.Property(payment => payment.Id).HasColumnName("id");
        builder.Property(payment => payment.OrderId).HasColumnName("order_id");
        builder.Property(payment => payment.Amount).HasColumnName("amount").HasPrecision(12, 2);
        builder.Property(payment => payment.PaidAt).HasColumnName("paid_at");
        builder.HasIndex(payment => payment.OrderId).HasDatabaseName("ix_payments_order");
        builder.HasOne<Order>().WithMany().HasForeignKey(payment => payment.OrderId);
    }
}
