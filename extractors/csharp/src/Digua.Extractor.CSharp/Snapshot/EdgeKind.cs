namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>邊的種類：呼叫、介面方法到實作、基底方法到覆寫。</summary>
public enum EdgeKind
{
    Calls,
    Implements,
    Overrides,
}
