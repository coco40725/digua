namespace Shop.Api.GraphQL;

public sealed class FieldBuilder(string name)
{
    public string Name { get; } = name;

    public FieldBuilder Resolve(Func<object, object> resolver) => this;
}
