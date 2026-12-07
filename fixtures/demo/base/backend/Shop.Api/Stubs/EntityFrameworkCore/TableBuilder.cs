namespace Microsoft.EntityFrameworkCore.Metadata.Builders;

public sealed class TableBuilder<TEntity>
    where TEntity : class
{
    public TableBuilder<TEntity> ExcludeFromMigrations(bool excluded = true) => this;
}
