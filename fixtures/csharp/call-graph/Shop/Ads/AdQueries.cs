using System.Data;
using Dapper;

namespace Shop.Ads;

public sealed class AdQueries(IDbConnection adConnection)
{
    public static string SelectCreatives = BuildCreativeSelect();

    public static string SelectLayouts = "SELECT code FROM ads.layout";

    public Task<IEnumerable<int>> FindActiveAsync(bool includeDeleted) =>
        adConnection.QueryAsync<int>("SELECT id FROM ads.creative".WithFilters(includeDeleted ? null : "deleted = 0"));

    public Task<IEnumerable<int>> FindFirstAsync() => adConnection.QueryAsync<int>("SELECT id FROM ads.creative".Limited());

    public Task<IEnumerable<int>> FindRewrittenAsync(string table) => adConnection.QueryAsync<int>("SELECT id FROM ads.creative".Rewrite(table));

    public Task<IEnumerable<int>> FindByKindAsync(string kind) => adConnection.QueryAsync<int>(SelectSql(kind) + " WHERE t.id = @Id");

    public Task<IEnumerable<int>> FindCreativeAsync(int id) => adConnection.QueryAsync<int>($"{SelectCreatives} WHERE c.id = @Id", new { Id = id });

    public Task<IEnumerable<int>> FindLayoutsAsync() => adConnection.QueryAsync<int>(SelectLayouts);

    public Task<IEnumerable<int>> FindByCodesAsync(IReadOnlyList<string> codes)
    {
        var (sql, parameters) = BuildCodeQuery(codes);

        return adConnection.QueryAsync<int>(sql, parameters);
    }

    public Task<IEnumerable<int>> FindNamesAsync(IEnumerable<int> ids)
    {
        var parts = ids.Distinct().Select(id => $"(SELECT id FROM ads.creative WHERE id = {id})");

        return adConnection.QueryAsync<int>(string.Join(" UNION ALL ", parts));
    }

    public Task<IEnumerable<int>> FindEverythingAsync() =>
        adConnection.QueryAsync<int>(string.Join(" UNION ALL ", new[] { "SELECT id FROM ads.creative", "SELECT width FROM ads.layout" }));

    public Task<IEnumerable<int>> FindPixelsAsync(bool onlyMine)
    {
        var sql = "SELECT id FROM ads.pixel WHERE enabled = 1";

        if (onlyMine)
        {
            sql += " AND owner = @Owner";
        }

        return adConnection.QueryAsync<int>(sql);
    }

    public Task<IEnumerable<int>> FindPixelsOrArchiveAsync(bool archived)
    {
        var sql = "SELECT id FROM ads.pixel";

        if (archived)
        {
            sql = "SELECT id FROM ads.pixel_archive";
        }

        return adConnection.QueryAsync<int>(sql);
    }

    public Task<IEnumerable<int>> CountCreativesAsync() => RunAsync("SELECT COUNT(*) FROM ads.creative");

    public Task<IEnumerable<int>> CountLayoutsAsync() => RunAsync($"SELECT COUNT(*) FROM {LayoutTable}");

    public Task<IEnumerable<int>> RunSharedAsync(string sql) => adConnection.QueryAsync<int>(sql);

    public Task<IEnumerable<int>> FindFilteredAsync(bool archived) => adConnection.QueryAsync<int>(BuildFiltered(archived));

    private const string LayoutTable = "ads.layout";

    private static string SelectSql(string kind) => $"SELECT t.id FROM {Table(kind)} t JOIN ads.layout l ON l.code = t.layout_code";

    private static string Table(string kind)
    {
        if (kind == "archive")
        {
            return "ads.creative_archive";
        }

        return "ads.creative";
    }

    private static string BuildFiltered(bool archived)
    {
        var select = archived ? "SELECT id FROM ads.creative_archive" : "SELECT id FROM ads.creative";

        return $"{select} WHERE deleted = 0";
    }

    private static string BuildCreativeSelect()
    {
        var columns = new List<string> { "c.id", "c.name" };

        return $"SELECT {string.Join(", ", columns)} FROM ads.creative c " + "JOIN ads.layout l ON l.code = c.layout_code";
    }

    private static (string Sql, object Parameters) BuildCodeQuery(IReadOnlyList<string> codes)
    {
        var clauses = codes.Select((code, index) => $"l.code = @Code{index}");
        var finalSql = $"{SelectCreatives} WHERE {string.Join(" OR ", clauses)}";

        return (finalSql, new { Codes = codes });
    }

    private Task<IEnumerable<int>> RunAsync(string sql) => adConnection.QueryAsync<int>(sql);
}
