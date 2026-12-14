namespace Shop.Tests;

public sealed class CatalogGraphqlTests
{
    private const string FeaturedQuery = """
        query Featured { featured { id ...OrderParts } }
        fragment OrderParts on Order { discount }
        """;

    public string LoadOrder() => Send("""order(id: 7) { id total }""");

    public string LoadFeatured() => Send(FeaturedQuery);

    public string RenameOrder(int id) => Send($$"""mutation { renameOrder(id: {{id}}, name: "x") { id } }""");

    public string SayHello() => Send("hello world");

    public string SendJson() => Send("""{ "query": 1 }""");

    private static string Send(string selection) => $"{{ {selection} }}";
}
