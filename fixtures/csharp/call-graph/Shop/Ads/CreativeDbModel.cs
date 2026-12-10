using Dapper.Contrib.Extensions;

namespace Shop.Ads;

[Table("ads.creative")]
public sealed class CreativeDbModel
{
    [Key]
    public int Id { get; set; }

    public string Name { get; set; } = string.Empty;

    [System.ComponentModel.DataAnnotations.Schema.Column("layout_code")]
    public string LayoutCode { get; set; } = string.Empty;

    public DateTime? EndDate { get; set; }

    [Computed]
    public DateTime UpdatedAt { get; set; }

    [Write(false)]
    public string Display { get; set; } = string.Empty;

    [System.ComponentModel.DataAnnotations.Schema.NotMapped]
    public string Preview { get; set; } = string.Empty;

    public List<string> Tags { get; set; } = [];
}
