using System.Linq.Expressions;

namespace Shop.HotChocolate;

public sealed class FieldDescriptor
{
    public FieldDescriptor Description(string description) => this;

    public FieldDescriptor Type<TType>() => this;

    public FieldDescriptor Resolve(Func<object, object?> resolver) => this;

    public FieldDescriptor ResolveWith<TResolver>(Expression<Func<TResolver, object?>> resolver) => this;
}
