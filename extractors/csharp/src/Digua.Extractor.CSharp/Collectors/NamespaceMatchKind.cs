namespace Digua.Extractor.CSharp.Collectors;

/// <summary>namespace 怎麼比：完全相同、相同或在底下（照段落切）、字串開頭相同、regex 對到其中一段。</summary>
public enum NamespaceMatchKind
{
    Exact,
    OrBelow,
    Prefix,
    Pattern,
}
