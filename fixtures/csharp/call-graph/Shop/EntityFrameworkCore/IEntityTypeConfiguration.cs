namespace Shop.EntityFrameworkCore;

public interface IEntityTypeConfiguration<TEntity>
    where TEntity : class
{
    void Configure(EntityTypeBuilder<TEntity> builder);
}
