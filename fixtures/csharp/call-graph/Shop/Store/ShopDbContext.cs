using Shop.EntityFrameworkCore;
using Shop.Orders;

namespace Shop.Store;

public sealed class ShopDbContext : DbContext
{
    public DbSet<Order> Orders => Set<Order>();

    public DbSet<Customer> Customers => Set<Customer>();

    public DbSet<AuditEntry> AuditEntries => Set<AuditEntry>();

    public DbSet<Coupon> Coupons => Set<Coupon>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Order>(order => order.ToTable("shop_orders"));
    }
}
