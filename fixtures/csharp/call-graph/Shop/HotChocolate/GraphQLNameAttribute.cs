namespace Shop.HotChocolate;

[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class GraphQLNameAttribute(string name) : Attribute
{
    public string Name { get; } = name;
}
