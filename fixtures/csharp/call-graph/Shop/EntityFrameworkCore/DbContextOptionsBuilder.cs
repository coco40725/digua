namespace Shop.EntityFrameworkCore;

public class DbContextOptionsBuilder
{
}

public sealed class DbContextOptionsBuilder<TContext> : DbContextOptionsBuilder
    where TContext : DbContext
{
}

public static class MySqlDbContextOptionsBuilderExtensions
{
    public static DbContextOptionsBuilder<TContext> UseMySql<TContext>(this DbContextOptionsBuilder<TContext> builder, string connectionString)
        where TContext : DbContext => builder;
}
