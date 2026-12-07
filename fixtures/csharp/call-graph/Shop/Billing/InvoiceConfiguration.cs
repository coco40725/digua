using Shop.EntityFrameworkCore;

namespace Shop.Billing;

public sealed class InvoiceConfiguration : IEntityTypeConfiguration<Invoice>
{
    public void Configure(EntityTypeBuilder<Invoice> builder)
    {
        builder.ToTable("invoices", "billing");
        builder.HasKey(invoice => invoice.Number);
        builder.Property(invoice => invoice.Amount).HasColumnName("amount_due").HasPrecision(12, 2);
        builder.Property(invoice => invoice.Note).IsRequired();
        builder.Property(invoice => invoice.Reference).HasColumnType("char(12)");
        builder.HasIndex(invoice => invoice.Reference).IsUnique().HasDatabaseName("ux_invoices_reference");
        builder.HasIndex(invoice => new { invoice.CustomerRef, invoice.IssuedAt });
        builder.HasOne(invoice => invoice.Customer).WithMany().HasForeignKey(invoice => invoice.CustomerRef);
    }
}
