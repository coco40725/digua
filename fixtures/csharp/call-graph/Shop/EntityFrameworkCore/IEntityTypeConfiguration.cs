namespace Shop.EntityFrameworkCore;

public interface IEntityTypeConfiguration<TEntity>
{
    void Configure(EntityTypeBuilder<TEntity> builder);
}
