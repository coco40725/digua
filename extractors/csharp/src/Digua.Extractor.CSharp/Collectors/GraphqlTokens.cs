namespace Digua.Extractor.CSharp.Collectors;

/// <summary>把一段文字切成 GraphQL 的 token；有 GraphQL 不允許的字元時回 null。</summary>
public static class GraphqlTokens
{
    private const string BlockQuote = "\"\"\"";
    private const string Spread = "...";
    private const string Punctuators = "{}()[]:=@$!|&";

    public static IReadOnlyList<GraphqlToken>? FindTokens(string text)
    {
        var tokens = new List<GraphqlToken>();
        var position = 0;

        while (position < text.Length)
        {
            var next = ReadToken(text, position, tokens);

            if (next < 0)
            {
                return null;
            }

            position = next;
        }

        return tokens;
    }

    private static int ReadToken(string text, int position, List<GraphqlToken> tokens)
    {
        var character = text[position];

        if (char.IsWhiteSpace(character) || character == ',' || character == '﻿')
        {
            return position + 1;
        }

        if (character == '#')
        {
            return SkipComment(text, position);
        }

        if (character == '"')
        {
            return ReadText(text, position, tokens);
        }

        return ReadPlainToken(text, position, tokens);
    }

    private static int ReadPlainToken(string text, int position, List<GraphqlToken> tokens)
    {
        var character = text[position];

        if (IsNameStart(character))
        {
            return Append(tokens, GraphqlTokenKind.Name, text, position, ScanWhile(text, position + 1, IsNamePart));
        }

        if (character == '-' || char.IsAsciiDigit(character))
        {
            return Append(tokens, GraphqlTokenKind.Number, text, position, ScanWhile(text, position + 1, IsNumberPart));
        }

        if (string.CompareOrdinal(text, position, Spread, 0, Spread.Length) == 0)
        {
            return Append(tokens, GraphqlTokenKind.Punctuator, text, position, position + Spread.Length);
        }

        return Punctuators.Contains(character) ? Append(tokens, GraphqlTokenKind.Punctuator, text, position, position + 1) : -1;
    }

    private static int ReadText(string text, int position, List<GraphqlToken> tokens)
    {
        var isBlock = string.CompareOrdinal(text, position, BlockQuote, 0, BlockQuote.Length) == 0;
        var end = isBlock ? FindBlockEnd(text, position + BlockQuote.Length) : FindQuoteEnd(text, position + 1);

        if (end < 0)
        {
            return -1;
        }

        tokens.Add(new GraphqlToken(GraphqlTokenKind.Text, string.Empty));

        return end;
    }

    private static int FindBlockEnd(string text, int start)
    {
        var end = text.IndexOf(BlockQuote, start, StringComparison.Ordinal);

        return end < 0 ? -1 : end + BlockQuote.Length;
    }

    private static int FindQuoteEnd(string text, int start)
    {
        for (var position = start; position < text.Length; position++)
        {
            if (text[position] == '\n')
            {
                return -1;
            }

            if (text[position] == '"')
            {
                return position + 1;
            }

            position += text[position] == '\\' ? 1 : 0;
        }

        return -1;
    }

    private static int SkipComment(string text, int position)
    {
        var end = text.IndexOf('\n', position);

        return end < 0 ? text.Length : end + 1;
    }

    private static int Append(List<GraphqlToken> tokens, GraphqlTokenKind kind, string text, int start, int end)
    {
        tokens.Add(new GraphqlToken(kind, text[start..end]));

        return end;
    }

    private static int ScanWhile(string text, int position, Func<char, bool> isPart)
    {
        while (position < text.Length && isPart(text[position]))
        {
            position++;
        }

        return position;
    }

    private static bool IsNameStart(char character) => character == '_' || char.IsAsciiLetter(character);

    private static bool IsNamePart(char character) => IsNameStart(character) || char.IsAsciiDigit(character);

    private static bool IsNumberPart(char character) => char.IsAsciiDigit(character) || character is '.' or 'e' or 'E' or '+' or '-';
}
