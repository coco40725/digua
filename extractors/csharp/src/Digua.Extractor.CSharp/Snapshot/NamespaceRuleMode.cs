namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>namespace 相依規則的種類：Forbid 是 from 不能用 to，Only 是 from 只能用 to。</summary>
public enum NamespaceRuleMode
{
    Forbid,
    Only,
}
