using System.Text.RegularExpressions;
using System.Xml;
using System.Xml.Linq;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>一段 XML doc 讀出的純文字：summary、returns、每個 param，空白合併成一格。</summary>
public sealed partial record XmlDocComment(string? Summary, string? Returns, IReadOnlyDictionary<string, string> DescriptionsByParameter)
{
    private static readonly XmlDocComment Empty = new(null, null, new Dictionary<string, string>(StringComparer.Ordinal));

    public static XmlDocComment Parse(string? documentationXml)
    {
        var member = string.IsNullOrWhiteSpace(documentationXml) ? null : LoadMember(documentationXml);

        if (member is null)
        {
            return Empty;
        }

        var descriptionsByParameter = member.Elements("param")
            .Select(parameter => (Name: (string?)parameter.Attribute("name"), Text: ReadText(parameter)))
            .Where(parameter => parameter.Name is not null && parameter.Text is not null)
            .GroupBy(parameter => parameter.Name!, StringComparer.Ordinal)
            .ToDictionary(group => group.Key, group => group.First().Text!, StringComparer.Ordinal);

        return new XmlDocComment(ReadText(member.Element("summary")), ReadText(member.Element("returns")), descriptionsByParameter);
    }

    public string? FindParameterDescription(string parameterName) => DescriptionsByParameter.GetValueOrDefault(parameterName);

    private static XElement? LoadMember(string documentationXml)
    {
        try
        {
            return XElement.Parse(documentationXml, LoadOptions.None);
        }
        catch (XmlException)
        {
            return null;
        }
    }

    private static string? ReadText(XElement? element)
    {
        if (element is null)
        {
            return null;
        }

        var text = string.Concat(element.Nodes().Select(RenderNode));
        var collapsedText = WhitespacePattern().Replace(text, " ").Trim();

        return collapsedText.Length == 0 ? null : collapsedText;
    }

    private static string RenderNode(XNode node)
    {
        return node switch
        {
            XText text => text.Value,
            XElement { Name.LocalName: "see" or "seealso" } reference => RenderReference(reference),
            XElement { Name.LocalName: "paramref" or "typeparamref" } parameterReference => (string?)parameterReference.Attribute("name") ?? string.Empty,
            XElement element => string.Concat(element.Nodes().Select(RenderNode)),
            _ => string.Empty,
        };
    }

    private static string RenderReference(XElement reference)
    {
        var cref = (string?)reference.Attribute("cref");
        var label = reference.Value.Length > 0 ? reference.Value : (string?)reference.Attribute("langword") ?? (string?)reference.Attribute("href");

        return label ?? (cref is null ? string.Empty : ShortenCref(cref));
    }

    private static string ShortenCref(string cref)
    {
        var withoutPrefix = cref.Length > 2 && cref[1] == ':' ? cref[2..] : cref;
        var parameterStart = withoutPrefix.IndexOf('(', StringComparison.Ordinal);
        var memberPath = parameterStart < 0 ? withoutPrefix : withoutPrefix[..parameterStart];

        return memberPath[(memberPath.LastIndexOf('.') + 1)..];
    }

    [GeneratedRegex(@"\s+")]
    private static partial Regex WhitespacePattern();
}
