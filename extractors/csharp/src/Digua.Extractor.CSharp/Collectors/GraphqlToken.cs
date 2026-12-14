namespace Digua.Extractor.CSharp.Collectors;

/// <summary>GraphQL 文件裡的一個 token：種類和原文；字串只留種類，不留內容。</summary>
public sealed record GraphqlToken(GraphqlTokenKind Kind, string Text)
{
    public bool IsPunctuator(string punctuator) => Kind == GraphqlTokenKind.Punctuator && Text == punctuator;

    public bool IsName(string name) => Kind == GraphqlTokenKind.Name && Text == name;
}
