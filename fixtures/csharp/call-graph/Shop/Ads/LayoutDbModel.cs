using Dapper.Contrib.Extensions;

namespace Shop.Ads;

[Table("ads.layout")]
public sealed class LayoutDbModel
{
    [ExplicitKey]
    public string Code { get; set; } = string.Empty;

    public int Width { get; set; }
}
