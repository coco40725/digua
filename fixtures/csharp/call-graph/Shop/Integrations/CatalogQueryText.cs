namespace Shop.Integrations;

public static class CatalogQueryText
{
    public static string DescribeFeatured() => "query Featured { featured { id } }";
}
