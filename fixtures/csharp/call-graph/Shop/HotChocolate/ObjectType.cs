namespace Shop.HotChocolate;

public abstract class ObjectType
{
    protected virtual void Configure(IObjectTypeDescriptor descriptor)
    {
    }
}

public abstract class ObjectType<TRuntimeType>
{
    protected virtual void Configure(IObjectTypeDescriptor<TRuntimeType> descriptor)
    {
    }
}
