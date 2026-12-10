using Digua.Extractor.CSharp.Snapshot;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>認出來的一個外部呼叫：哪個服務、哪一種、打什麼，服務名是不是推測的。</summary>
public sealed record ExternalTarget(string Service, ExternalCallKind Kind, string Target, bool Heuristic);
