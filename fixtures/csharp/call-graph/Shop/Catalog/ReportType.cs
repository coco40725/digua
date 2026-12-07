using Shop.HotChocolate;

namespace Shop.Catalog;

public sealed class ReportType : ObjectType
{
    protected override void Configure(IObjectTypeDescriptor descriptor)
    {
        descriptor.Field("rows").Resolve(context => OrderLabels.Describe(3));
    }
}
