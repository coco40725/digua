namespace Digua.Extractor.CSharp.Model;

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
