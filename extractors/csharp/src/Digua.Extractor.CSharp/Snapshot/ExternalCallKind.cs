namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>對外呼叫的種類。</summary>
public enum ExternalCallKind
{
    Http,
    Grpc,
    Storage,
    Cache,
    Queue,
    Search,
}
