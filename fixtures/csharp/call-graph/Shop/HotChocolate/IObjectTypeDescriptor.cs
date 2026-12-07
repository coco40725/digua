using System.Linq.Expressions;

namespace Shop.HotChocolate;

public interface IObjectTypeDescriptor
{
    IObjectTypeDescriptor Name(string name);

    FieldDescriptor Field(string name);
}

public interface IObjectTypeDescriptor<TRuntimeType> : IObjectTypeDescriptor
{
    FieldDescriptor Field<TValue>(Expression<Func<TRuntimeType, TValue>> property);
}
