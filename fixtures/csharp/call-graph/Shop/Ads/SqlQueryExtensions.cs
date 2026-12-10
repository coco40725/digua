namespace Shop.Ads;

public static class SqlQueryExtensions
{
    public static string WithFilters(this string query, params string?[] conditions)
    {
        var joined = string.Join(" AND ", conditions.Where(condition => !string.IsNullOrEmpty(condition)));

        if (joined == string.Empty)
        {
            return query;
        }

        return $"{query} WHERE {joined}";
    }

    public static string Limited(this string query) => query + " LIMIT 10";

    public static string Rewrite(this string query, string table) => query.Replace("ads.creative", table, StringComparison.Ordinal);
}
