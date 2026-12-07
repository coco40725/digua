using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Microsoft.EntityFrameworkCore;

public sealed class ModelBuilder
{
    public ModelBuilder Entity<TEntity>(Action<EntityTypeBuilder<TEntity>> buildAction)
        where TEntity : class => this;

    public ModelBuilder ApplyConfiguration<TEntity>(IEntityTypeConfiguration<TEntity> configuration)
        where TEntity : class => this;
}
