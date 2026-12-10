using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>method、建構子、resolver 的說明：簽章用短型別名，摘要與參數說明讀 XML doc。</summary>
public static class SymbolDocs
{
    private static readonly SymbolDisplayFormat TypeFormat = new(
        typeQualificationStyle: SymbolDisplayTypeQualificationStyle.NameOnly,
        genericsOptions: SymbolDisplayGenericsOptions.IncludeTypeParameters,
        miscellaneousOptions: SymbolDisplayMiscellaneousOptions.UseSpecialTypes
            | SymbolDisplayMiscellaneousOptions.IncludeNullableReferenceTypeModifier
            | SymbolDisplayMiscellaneousOptions.EscapeKeywordIdentifiers);

    private static readonly SymbolDisplayFormat SignatureFormat = TypeFormat
        .WithMemberOptions(SymbolDisplayMemberOptions.IncludeType | SymbolDisplayMemberOptions.IncludeParameters | SymbolDisplayMemberOptions.IncludeExplicitInterface)
        .WithParameterOptions(SymbolDisplayParameterOptions.IncludeType
            | SymbolDisplayParameterOptions.IncludeName
            | SymbolDisplayParameterOptions.IncludeParamsRefOut
            | SymbolDisplayParameterOptions.IncludeDefaultValue
            | SymbolDisplayParameterOptions.IncludeExtensionThis);

    public static SymbolDoc? CreateMemberDoc(IMethodSymbol method, SyntaxNode declaration)
    {
        if (method.MethodKind is MethodKind.PropertyGet or MethodKind.PropertySet or MethodKind.EventAdd or MethodKind.EventRemove)
        {
            return null;
        }

        var modifiers = declaration is BaseMethodDeclarationSyntax member ? member.Modifiers.ToString() : string.Empty;
        var displayedSignature = method.ToDisplayString(SignatureFormat);
        var signature = modifiers.Length == 0 ? displayedSignature : $"{modifiers} {displayedSignature}";

        return CreateDoc(method, signature);
    }

    public static SymbolDoc? CreateLambdaDoc(IMethodSymbol? lambda)
    {
        if (lambda is null)
        {
            return null;
        }

        var parameterList = string.Join(", ", lambda.Parameters.Select(parameter => $"{FormatType(parameter.Type)} {parameter.Name}"));
        var returnType = lambda.ReturnsVoid ? "void" : FormatType(lambda.ReturnType);

        return CreateDoc(lambda, $"({parameterList}) => {returnType}");
    }

    public static string FormatType(ITypeSymbol type) => type.ToDisplayString(TypeFormat);

    private static SymbolDoc CreateDoc(IMethodSymbol method, string signature)
    {
        var comment = XmlDocComment.Parse(method.GetDocumentationCommentXml());
        var parameters = method.Parameters
            .Select(parameter => new DocParameter(parameter.Name, FormatType(parameter.Type), comment.FindParameterDescription(parameter.Name)))
            .ToList();
        var returns = method.ReturnsVoid ? null : new DocReturn(FormatType(method.ReturnType), comment.Returns);

        return new SymbolDoc(comment.Summary, signature, parameters.Count == 0 ? null : parameters, returns);
    }
}
