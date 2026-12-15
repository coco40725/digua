namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>外部會觸發的入口與它的路由或名稱；Registration 是背景服務註冊給 host 啟動的那一行。</summary>
public sealed record EntrypointEntry(EntrypointKind Kind, string Route, EvidenceEntry? Registration = null);
