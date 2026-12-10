namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>型別宣告的種類；record struct 也算 record。</summary>
public enum TypeDeclarationKind
{
    Class,
    Record,
    Struct,
    Interface,
    Enum,
    Delegate,
}
