namespace Shop.EntityFrameworkCore;

public sealed class TableBuilder<TEntity>
{
    public TableBuilder<TEntity> ExcludeFromMigrations(bool excluded = true) => this;
}
