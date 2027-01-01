using System.Collections;

namespace Shop.EntityFrameworkCore;

public sealed class DbSet<TEntity> : IEnumerable<TEntity>
{
    public void Add(TEntity entity)
    {
    }

    public void Update(TEntity entity)
    {
    }

    public void Remove(TEntity entity)
    {
    }

    public IEnumerator<TEntity> GetEnumerator() => Enumerable.Empty<TEntity>().GetEnumerator();

    IEnumerator IEnumerable.GetEnumerator() => GetEnumerator();
}
