namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>一個 symbol 送出的 GraphQL 請求：operation 種類、根欄位、巢狀欄位路徑；沒有巢狀欄位時 NestedFields 是 null。</summary>
public sealed record OutboundRequestEntry(string From, string Protocol, string Operation, IReadOnlyList<string> RootFields, IReadOnlyList<string>? NestedFields, EvidenceEntry? Evidence);
