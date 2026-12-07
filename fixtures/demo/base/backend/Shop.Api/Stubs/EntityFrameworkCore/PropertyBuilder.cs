namespace Microsoft.EntityFrameworkCore.Metadata.Builders;

public sealed class PropertyBuilder<TProperty>
{
    public PropertyBuilder<TProperty> HasColumnName(string name) => this;

    public PropertyBuilder<TProperty> HasColumnType(string typeName) => this;

    public PropertyBuilder<TProperty> HasPrecision(int precision, int scale) => this;

    public PropertyBuilder<TProperty> IsRequired(bool required = true) => this;
}
