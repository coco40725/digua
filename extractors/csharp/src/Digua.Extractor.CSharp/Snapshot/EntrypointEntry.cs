namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>外部會觸發的入口與它的路由或名稱。</summary>
public sealed record EntrypointEntry(EntrypointKind Kind, string Route);
