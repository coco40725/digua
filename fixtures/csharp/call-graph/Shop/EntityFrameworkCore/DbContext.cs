namespace Shop.EntityFrameworkCore;

public abstract class DbContext
{
    public DbSet<TEntity> Set<TEntity>() => new();

    public void Add(object entity)
    {
    }

    public Task<int> SaveChangesAsync() => Task.FromResult(0);

    protected virtual void OnModelCreating(ModelBuilder modelBuilder)
    {
    }
}
