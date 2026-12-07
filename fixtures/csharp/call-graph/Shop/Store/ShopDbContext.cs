using Shop.Billing;
using Shop.EntityFrameworkCore;
using Shop.Orders;

namespace Shop.Store;

public sealed class ShopDbContext : DbContext
{
    public DbSet<Order> Orders => Set<Order>();

    public DbSet<Customer> Customers => Set<Customer>();

    public DbSet<AuditEntry> AuditEntries => Set<AuditEntry>();

    public DbSet<Coupon> Coupons => Set<Coupon>();

    public DbSet<Invoice> Invoices => Set<Invoice>();

    public DbSet<InvoiceLine> InvoiceLines => Set<InvoiceLine>();

    public DbSet<GiftCard> GiftCards => Set<GiftCard>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Order>(order => order.ToTable("shop_orders"));
        modelBuilder.Entity<ArchivedInvoice>(archived => archived.ToTable("archived_invoices", "billing", table => table.ExcludeFromMigrations()));
    }
}
