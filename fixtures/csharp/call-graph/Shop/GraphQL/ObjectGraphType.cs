namespace Shop.GraphQL;

public abstract class ObjectGraphType
{
    protected FieldBuilder Field(string name) => new(name);
}
