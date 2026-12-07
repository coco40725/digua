using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Shop.Store;

namespace Shop.Billing;

public sealed class GiftCard
{
    [Key]
    public string Code { get; set; } = string.Empty;

    [Column("balance_cents", TypeName = "numeric(18)")]
    public long BalanceCents { get; set; }

    [Required]
    public string? Owner { get; set; }

    [NotMapped]
    public string Display { get; set; } = string.Empty;

    public int? HeldBy { get; set; }

    public int? IssuedBy { get; set; }

    [ForeignKey(nameof(IssuedBy))]
    public Customer? Issuer { get; set; }
}
