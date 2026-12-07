using Shop.HotChocolate;

namespace Shop.Catalog;

public sealed class SearchQueryExtension : ObjectTypeExtension
{
    protected override void Configure(IObjectTypeDescriptor descriptor)
    {
        descriptor.Name(OperationTypeNames.Query);
        descriptor.Field("search").Resolve(context => OrderLabels.Describe(2));
    }
}
