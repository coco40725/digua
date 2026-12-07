using Microsoft.EntityFrameworkCore;
using Shop.Api.Checkout;
using Shop.Api.Orders;

namespace Shop.Api.Data;

/// <summary>EF Core 的進入點；shop.orders 由 SQL migration 管理，這裡只借來當外鍵的對象。</summary>
public sealed class ShopDbContext : DbContext
{
    public DbSet<Payment> Payments => Set<Payment>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Order>(order =>
        {
            order.ToTable("orders", "shop", table => table.ExcludeFromMigrations());
            order.Property(existing => existing.Id).HasColumnName("id");
        });
        modelBuilder.ApplyConfiguration(new PaymentConfiguration());
    }
}
