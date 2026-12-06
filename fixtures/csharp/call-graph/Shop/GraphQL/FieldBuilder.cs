namespace Shop.GraphQL;

public sealed class FieldBuilder(string name)
{
    public string Name { get; } = name;

    public FieldBuilder Description(string description) => this;

    public FieldBuilder ResolveAsync(Func<object, Task<object>> resolver) => this;
}
