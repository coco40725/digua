namespace Dapper.Contrib.Extensions;

[AttributeUsage(AttributeTargets.Class)]
public sealed class TableAttribute(string tableName) : Attribute
{
    public string Name { get; } = tableName;
}

[AttributeUsage(AttributeTargets.Property)]
public sealed class KeyAttribute : Attribute;

[AttributeUsage(AttributeTargets.Property)]
public sealed class ExplicitKeyAttribute : Attribute;

[AttributeUsage(AttributeTargets.Property)]
public sealed class ComputedAttribute : Attribute;

[AttributeUsage(AttributeTargets.Property)]
public sealed class WriteAttribute(bool write) : Attribute
{
    public bool Write { get; } = write;
}
