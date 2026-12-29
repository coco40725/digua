namespace Digua.Extractor.CSharp.Collectors;

/// <summary>一段程式碰到的一個真東西，Target 是給人看的名稱。</summary>
public sealed record TestTouch(TestTouchKind Kind, string Target);
