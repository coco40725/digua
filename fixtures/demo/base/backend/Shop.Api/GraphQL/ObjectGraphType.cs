namespace Shop.Api.GraphQL;

public abstract class ObjectGraphType
{
    public string Name { get; set; } = string.Empty;

    protected FieldBuilder Field(string name) => new(name);
}
