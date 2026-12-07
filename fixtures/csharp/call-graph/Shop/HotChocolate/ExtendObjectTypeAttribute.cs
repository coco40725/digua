namespace Shop.HotChocolate;

[AttributeUsage(AttributeTargets.Class)]
public sealed class ExtendObjectTypeAttribute(string name) : Attribute
{
    public string Name { get; } = name;
}
