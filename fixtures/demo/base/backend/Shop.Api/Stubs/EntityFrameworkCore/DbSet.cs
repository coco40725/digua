namespace Microsoft.EntityFrameworkCore;

public sealed class DbSet<TEntity>
    where TEntity : class
{
    public void Add(TEntity entity)
    {
    }
}
