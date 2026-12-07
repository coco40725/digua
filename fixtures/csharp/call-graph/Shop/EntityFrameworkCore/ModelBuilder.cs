namespace Shop.EntityFrameworkCore;

public sealed class ModelBuilder
{
    public ModelBuilder Entity<TEntity>(Action<EntityTypeBuilder<TEntity>> configure)
        where TEntity : class => this;
}
