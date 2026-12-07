namespace Shop.EntityFrameworkCore;

public sealed class EntityTypeBuilder<TEntity>
{
    public EntityTypeBuilder<TEntity> ToTable(string name) => this;
}
