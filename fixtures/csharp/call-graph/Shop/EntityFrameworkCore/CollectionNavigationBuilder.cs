namespace Shop.EntityFrameworkCore;

public sealed class CollectionNavigationBuilder<TEntity, TRelatedEntity>
    where TEntity : class
    where TRelatedEntity : class
{
    public ReferenceCollectionBuilder<TEntity, TRelatedEntity> WithOne() => new();
}
