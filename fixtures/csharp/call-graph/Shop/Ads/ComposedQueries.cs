using System.Data;
using System.Text;
using Dapper;

namespace Shop.Ads;

public sealed class ComposedQueries(IDbConnection adConnection)
{
    public Task<IEnumerable<int>> FindByStateAsync(bool archived) =>
        adConnection.QueryAsync<int>(archived ? "SELECT id FROM ads.creative_archive" : "SELECT id FROM ads.creative");

    public Task<IEnumerable<int>> FindLiveAsync() => adConnection.QueryAsync<int>(BuildSelect(archived: false));

    public Task<IEnumerable<int>> FindPixelsOrInputAsync(string? table)
    {
        var sql = "SELECT id FROM ads.pixel";

        if (table is not null)
        {
            sql = table;
        }

        return adConnection.QueryAsync<int>(sql);
    }

    public Task<IEnumerable<int>> FindReplacedPixelsAsync()
    {
        var sql = "SELECT id FROM ads.pixel";

        sql = "SELECT id FROM ads.pixel_v2";

        return adConnection.QueryAsync<int>(sql);
    }

    public Task<IEnumerable<int>> FindOptionallyLiveAsync(bool onlyLive)
    {
        var filter = string.Empty;

        if (onlyLive)
        {
            filter = " WHERE live = 1";
        }

        return adConnection.QueryAsync<int>($"SELECT id FROM ads.creative_live{filter}");
    }

    public Task<IEnumerable<int>> FindSortedAsync(bool sorted)
    {
        string? order = null;

        if (sorted)
        {
            order = " ORDER BY id";
        }

        return adConnection.QueryAsync<int>("SELECT id FROM ads.creative_sorted" + order);
    }

    public Task<IEnumerable<int>> FindByKindOrThrowAsync(int kind)
    {
        var table = kind == 1 ? "ads.creative_one" : kind == 2 ? "ads.creative_two" : throw new ArgumentOutOfRangeException(nameof(kind));

        return adConnection.QueryAsync<int>($"SELECT id FROM {table}");
    }

    public Task<IEnumerable<int>> FindBySizeAsync(int size)
    {
        var sql = size switch
        {
            1 => "SELECT id FROM ads.creative_small",
            2 => "SELECT id FROM ads.creative_medium",
            _ => "SELECT id FROM ads.creative_large",
        };

        return adConnection.QueryAsync<int>(sql);
    }

    public Task<IEnumerable<int>> FindManyShapesAsync(bool a, bool b, bool c, bool d, bool e, bool f) =>
        adConnection.QueryAsync<int>($"SELECT id FROM ads.creative_many WHERE {(a ? "a1" : "a2")} {(b ? "b1" : "b2")} {(c ? "c1" : "c2")} {(d ? "d1" : "d2")} {(e ? "e1" : "e2")} {(f ? "f1" : "f2")}");

    public Task<IEnumerable<int>> FindByUnknownSelectAsync(string select) => adConnection.QueryAsync<int>($"{select} WHERE deleted = 0");

    public Task<IEnumerable<int>> FindFilteredCreativesAsync(bool onlyLive, bool withLayout)
    {
        var joins = new HashSet<string>();
        var filters = new List<string> { "c.deleted = 0" };

        if (onlyLive)
        {
            filters.Add("c.live = 1");
        }

        if (withLayout)
        {
            filters.Add("l.width > 0");
            joins.Add("JOIN ads.layout l ON l.code = c.layout_code");
            joins.Add("JOIN ads.layout l ON l.code = c.layout_code");
        }

        var where = string.Join(" AND ", filters.Select(filter => $"({filter})").ToArray());

        return adConnection.QueryAsync<int>($"SELECT c.id FROM ads.creative c {string.Join(" ", joins)} WHERE {where}");
    }

    public Task<IEnumerable<int>> FindWithJoinsAsync(bool withLayout)
    {
        var allJoins = new Dictionary<string, string>
        {
            { "l", "JOIN ads.layout l ON l.code = c.layout_code" },
            { "p", "JOIN ads.pixel p ON p.creative_id = c.id" },
        };
        var needed = new List<string>();

        if (withLayout)
        {
            needed.Add("l");
        }

        needed.Add("p");

        return adConnection.QueryAsync<int>("SELECT c.id FROM ads.creative c " + string.Join(" ", needed.OrderBy(key => key).Select(key => allJoins[key])));
    }

    public Task<IEnumerable<int>> FindIndexedJoinAsync()
    {
        var joins = new Dictionary<string, string> { ["l"] = "JOIN ads.layout_indexed l ON l.code = c.layout_code" };

        return adConnection.QueryAsync<int>("SELECT c.id FROM ads.creative c " + joins["l"]);
    }

    public Task<IEnumerable<int>> FindWithSharedFiltersAsync()
    {
        var filters = new List<string> { "deleted = 0" };

        AddDefaultFilters(filters);

        return adConnection.QueryAsync<int>("SELECT id FROM ads.creative_shared WHERE " + string.Join(" AND ", filters));
    }

    public Task<IEnumerable<int>> FindBuiltAsync(bool withLayout)
    {
        var builder = new StringBuilder("SELECT c.id");

        builder.AppendLine(" FROM ads.creative c");

        if (withLayout)
        {
            builder.Append("JOIN ads.layout l ").Append("ON l.code = c.layout_code");
        }

        builder.AppendFormat(" WHERE c.id > {0} AND c.kind = '{1}'", 10, "banner");

        return adConnection.QueryAsync<int>(builder.ToString());
    }

    public Task<IEnumerable<int>> FindBuiltElsewhereAsync()
    {
        var builder = new StringBuilder("SELECT id FROM ads.creative_built");

        AppendPaging(builder);

        return adConnection.QueryAsync<int>(builder.ToString());
    }

    public Task<int> PauseAsync() => new CreativeAction("UPDATE ads.creative SET live = 0").ExecuteAsync(adConnection);

    public Task<int> ResumeAsync()
    {
        var sql = "UPDATE ads.creative SET live = 1";
        var action = new CreativeAction(sql);

        return action.ExecuteAsync(adConnection);
    }

    public Task<int> ArchiveAsync() => new ArchiveCreativeAction().ExecuteAsync(adConnection);

    public Task<int> ClearPixelsAsync() => new PixelAction("DELETE FROM ads.pixel").ExecuteAsync(adConnection);

    public Task<int> RunMutableAsync() => new MutableAction("DELETE FROM ads.mutable").ExecuteAsync(adConnection);

    public Task<IEnumerable<int>> CountPixelsAsync() => CountThrough("SELECT COUNT(*) FROM ads.pixel");

    public Task<IEnumerable<int>> CountLayoutsDeepAsync() => DeepFirst("SELECT COUNT(*) FROM ads.layout_deep");

    private static string BuildSelect(bool archived) => (archived ? "SELECT id FROM ads.creative_archive" : "SELECT id FROM ads.creative") + " WHERE deleted = 0";

    private static void AddDefaultFilters(List<string> filters) => filters.Add("live = 1");

    private static void AppendPaging(StringBuilder builder) => builder.Append(" LIMIT 10");

    private Task<IEnumerable<int>> CountThrough(string sql) => CountDirect(sql);

    private Task<IEnumerable<int>> CountDirect(string query) => adConnection.QueryAsync<int>(query);

    private Task<IEnumerable<int>> DeepFirst(string sql) => DeepSecond(sql);

    private Task<IEnumerable<int>> DeepSecond(string sql) => DeepThird(sql);

    private Task<IEnumerable<int>> DeepThird(string sql) => DeepRun(sql);

    private Task<IEnumerable<int>> DeepRun(string sql) => adConnection.QueryAsync<int>(sql);
}
