namespace Digua.Extractor.CSharp.Collectors;

/// <summary>一段 SQL 可能的字串，最多 32 個；IsPartial 表示有些分支還原不出來，只列了還原得出來的。</summary>
public sealed record SqlValues(IReadOnlyList<string> Texts, bool IsPartial)
{
    public const int MaxCount = 32;

    public static SqlValues Empty { get; } = new([], false);

    public static SqlValues Of(string text) => new([text], false);

    public static SqlValues? Union(IEnumerable<SqlValues?> alternatives)
    {
        var list = alternatives.ToList();
        var known = list.OfType<SqlValues>().ToList();

        if (known.Count == 0)
        {
            return null;
        }

        var isPartial = known.Count < list.Count || known.Any(values => values.IsPartial);

        return new SqlValues(Limit(known.SelectMany(values => values.Texts)), isPartial);
    }

    public static SqlValues Join(SqlValues separator, IEnumerable<SqlValues> parts)
    {
        var joined = Of(string.Empty);
        var isFirst = true;

        foreach (var part in parts)
        {
            joined = isFirst ? joined.Concat(part) : joined.Concat(separator).Concat(part);
            isFirst = false;
        }

        return joined;
    }

    public SqlValues Concat(SqlValues other)
    {
        var texts = Texts.SelectMany(left => other.Texts.Select(right => left + right));

        return new SqlValues(Limit(texts), IsPartial || other.IsPartial);
    }

    public SqlValues Map(Func<string, string> transform) => this with { Texts = Limit(Texts.Select(transform)) };

    private static List<string> Limit(IEnumerable<string> texts) => texts.Distinct(StringComparer.Ordinal).Take(MaxCount).ToList();
}
