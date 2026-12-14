namespace Digua.Extractor.CSharp.Collectors;

/// <summary>selection set 裡一項的種類。</summary>
public enum GraphqlSelectionKind
{
    Field,
    FragmentSpread,
    InlineFragment,
}
