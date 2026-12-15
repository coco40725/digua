using Digua.Extractor.CSharp.Snapshot;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>一筆 DI 註冊：交給哪個實作型別，註冊寫在哪一行。</summary>
public sealed record ServiceRegistration(string ImplementationKey, EvidenceEntry Evidence);
