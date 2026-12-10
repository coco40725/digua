namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>一個 symbol 的說明：XML doc 的摘要、簽章、參數與回傳值。</summary>
public sealed record SymbolDoc(string? Summary, string? Signature, IReadOnlyList<DocParameter>? Params, DocReturn? Returns);
