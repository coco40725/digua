using System.ComponentModel.DataAnnotations.Schema;
using Shop.EntityFrameworkCore;

namespace Shop.Store;

[Table("customer_accounts")]
public sealed class Customer
{
    public int Id { get; init; }
}

public sealed class AuditEntry
{
    public int Id { get; init; }
}

public sealed class Coupon
{
    public int Id { get; init; }
}

public sealed class AuditEntryConfiguration : IEntityTypeConfiguration<AuditEntry>
{
    public void Configure(EntityTypeBuilder<AuditEntry> builder) => builder.ToTable("audit_log");
}
