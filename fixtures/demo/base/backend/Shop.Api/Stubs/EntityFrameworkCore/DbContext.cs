namespace Microsoft.EntityFrameworkCore;

public abstract class DbContext
{
    public DbSet<TEntity> Set<TEntity>()
        where TEntity : class => new();

    protected virtual void OnModelCreating(ModelBuilder modelBuilder)
    {
    }
}
