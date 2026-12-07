using System.Linq.Expressions;

namespace Microsoft.EntityFrameworkCore.Metadata.Builders;

public sealed class ReferenceNavigationBuilder<TEntity, TRelatedEntity>
    where TEntity : class
    where TRelatedEntity : class
{
    public ReferenceCollectionBuilder<TRelatedEntity, TEntity> WithMany(Expression<Func<TRelatedEntity, IEnumerable<TEntity>?>>? navigationExpression = null) => new();
}
