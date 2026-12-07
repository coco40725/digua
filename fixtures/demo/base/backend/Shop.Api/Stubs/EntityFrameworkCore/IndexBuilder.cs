namespace Microsoft.EntityFrameworkCore.Metadata.Builders;

public sealed class IndexBuilder<TEntity>
{
    public IndexBuilder<TEntity> IsUnique(bool unique = true) => this;

    public IndexBuilder<TEntity> HasDatabaseName(string name) => this;
}
