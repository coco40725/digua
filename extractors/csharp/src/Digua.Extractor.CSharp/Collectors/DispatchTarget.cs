using Digua.Extractor.CSharp.Snapshot;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>一個呼叫實際執行的成員 id，和決定它的 DI 註冊（型別只有一個實作時沒有）。</summary>
public sealed record DispatchTarget(string ToId, EvidenceEntry? Registration);
