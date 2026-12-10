namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>一個 symbol 呼叫外部系統的地方；Heuristic 表示服務名是推測的。</summary>
public sealed record ExternalCallEntry(string From, string Service, ExternalCallKind Kind, string Target, bool Heuristic, SourceLocation? Location);
