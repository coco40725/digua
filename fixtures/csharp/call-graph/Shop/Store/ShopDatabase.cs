using Shop.EntityFrameworkCore;

namespace Shop.Store;

public static class ShopDatabase
{
    public static DbContextOptionsBuilder<ShopDbContext> Configure(DbContextOptionsBuilder<ShopDbContext> options) => options.UseMySql("Server=shop");

    public static string ExportLegacy(LegacyExport export) => export.UseSqlServer("Server=legacy");
}

public sealed class LegacyExport
{
    public string UseSqlServer(string connectionString) => connectionString;
}
