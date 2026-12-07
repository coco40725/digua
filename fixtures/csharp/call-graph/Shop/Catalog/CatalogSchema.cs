using Shop.HotChocolate;

namespace Shop.Catalog;

public static class CatalogSchema
{
    public static RequestExecutorBuilder AddCatalog(RequestExecutorBuilder builder) => builder.AddQueryType<CatalogQuery>();
}
