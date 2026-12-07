using System.Linq.Expressions;

namespace Microsoft.EntityFrameworkCore.Metadata.Builders;

public sealed class ReferenceCollectionBuilder<TPrincipalEntity, TDependentEntity>
    where TPrincipalEntity : class
    where TDependentEntity : class
{
    public ReferenceCollectionBuilder<TPrincipalEntity, TDependentEntity> HasForeignKey(Expression<Func<TDependentEntity, object?>> foreignKeyExpression) => this;
}
