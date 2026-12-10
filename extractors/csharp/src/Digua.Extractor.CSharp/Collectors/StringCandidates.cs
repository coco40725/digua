namespace Digua.Extractor.CSharp.Collectors;

/// <summary>一個字串運算式可能的值；讀不到的片段寫成 *，這時 IsExact 是 false。</summary>
public sealed record StringCandidates(IReadOnlyList<string> Values, bool IsExact)
{
    public const string Hole = "*";

    public static StringCandidates None { get; } = new([], true);

    public static StringCandidates Unknown { get; } = new([Hole], false);

    public static StringCandidates Exact(string value) => new([value], true);
}
