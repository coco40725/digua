namespace Shop.HotChocolate;

[AttributeUsage(AttributeTargets.Class)]
public sealed class ObjectTypeAttribute<TRuntimeType> : Attribute
{
}
