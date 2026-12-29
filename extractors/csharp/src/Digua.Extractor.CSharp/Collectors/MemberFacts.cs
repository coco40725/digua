namespace Digua.Extractor.CSharp.Collectors;

/// <summary>一段程式做了什麼：呼叫哪些成員、建立、註冊或 mock 掉哪些型別、碰到哪些真東西、有沒有解析不出來的呼叫。</summary>
public sealed class MemberFacts
{
    public HashSet<string> Calls { get; } = new(StringComparer.Ordinal);

    public HashSet<string> CreatedTypes { get; } = new(StringComparer.Ordinal);

    public HashSet<string> RegisteredTypes { get; } = new(StringComparer.Ordinal);

    public HashSet<string> MockedTypes { get; } = new(StringComparer.Ordinal);

    public List<TestTouch> Touches { get; } = [];

    public bool HasUnresolvedCall { get; set; }
}
