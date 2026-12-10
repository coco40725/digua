using System.Globalization;
using System.Text.RegularExpressions;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>StringBuilder 區域變數組出的 SQL：建構時的字串，加上每一個 Append、AppendLine、AppendFormat，照程式裡的位置接起來。</summary>
public sealed class SqlStringBuilders(SqlTextResolver resolver)
{
    private const string BuilderType = "System.Text.StringBuilder";
    private static readonly HashSet<string> AppendMethods = ["Append", "AppendLine", "AppendFormat"];
    private static readonly HashSet<string> ReadingMembers = ["ToString", "Length"];
    private static readonly Regex FormatItem = new(@"\{\{|\}\}|\{(\d+)[^{}]*\}", RegexOptions.CultureInvariant);

    public static bool IsBuilder(ITypeSymbol? type) => type?.WithNullableAnnotation(NullableAnnotation.NotAnnotated).ToDisplayString() == BuilderType;

    public SqlValues? ResolveBuilder(ILocalSymbol local, SemanticModel model, SqlFrame frame)
    {
        var creation = SqlLocalValues.FindInitializer(local) is { } syntax ? model.GetOperation(syntax) as IObjectCreationOperation : null;
        var references = SqlLocalValues.ListReferences(local, model);
        var appends = new List<InvocationExpressionSyntax>();

        if (creation is null || !IsBuilder(creation.Type) || references is null || !references.All(reference => CollectAppends(reference, appends)))
        {
            return null;
        }

        var initial = ReadInitialText(creation, model, frame);

        return appends.OrderBy(append => append.ArgumentList.SpanStart).Aggregate(initial, (text, append) => text?.Concat(ResolveAppend(append, model, frame)));
    }

    private static bool CollectAppends(IdentifierNameSyntax reference, List<InvocationExpressionSyntax> appends)
    {
        ExpressionSyntax node = reference;

        while (node.Parent is MemberAccessExpressionSyntax { Parent: InvocationExpressionSyntax invocation } access && access.Expression == node && AppendMethods.Contains(access.Name.Identifier.ValueText))
        {
            appends.Add(invocation);
            node = invocation;
        }

        return node.Parent switch
        {
            ExpressionStatementSyntax => node != reference,
            MemberAccessExpressionSyntax access => access.Expression == node && ReadingMembers.Contains(access.Name.Identifier.ValueText) && !IsWritten(access),
            _ => false,
        };
    }

    private static bool IsWritten(ExpressionSyntax target)
    {
        return target.Parent is AssignmentExpressionSyntax assignment && assignment.Left == target || target.Parent is PostfixUnaryExpressionSyntax or PrefixUnaryExpressionSyntax;
    }

    private static SqlValues ApplyFormat(string format, IReadOnlyList<SqlValues> items)
    {
        var formatted = SqlValues.Of(string.Empty);
        var position = 0;

        foreach (Match match in FormatItem.Matches(format))
        {
            var item = match.Groups[1].Success ? items.ElementAtOrDefault(int.Parse(match.Groups[1].Value, CultureInfo.InvariantCulture)) : SqlValues.Of(match.Value[..1]);

            formatted = formatted.Concat(SqlValues.Of(format[position..match.Index])).Concat(item ?? SqlValues.Of(SqlTextResolver.Hole));
            position = match.Index + match.Length;
        }

        return formatted.Concat(SqlValues.Of(format[position..]));
    }

    private SqlValues? ReadInitialText(IObjectCreationOperation creation, SemanticModel model, SqlFrame frame)
    {
        var text = creation.Arguments.FirstOrDefault(argument => argument.Value.Type?.SpecialType == SpecialType.System_String);

        return text?.Value.Syntax is ExpressionSyntax expression ? resolver.ResolvePiece(expression, model, frame) : SqlValues.Of(string.Empty);
    }

    private SqlValues ResolveAppend(InvocationExpressionSyntax append, SemanticModel model, SqlFrame frame)
    {
        var name = ((MemberAccessExpressionSyntax)append.Expression).Name.Identifier.ValueText;
        var arguments = append.ArgumentList.Arguments;

        return name switch
        {
            "AppendLine" => (arguments is [var line] ? resolver.ResolvePiece(line.Expression, model, frame) : SqlValues.Of(string.Empty)).Concat(SqlValues.Of("\n")),
            "AppendFormat" => ResolveFormat(append, model, frame),
            _ => arguments is [var piece] ? resolver.ResolvePiece(piece.Expression, model, frame) : SqlValues.Of(SqlTextResolver.Hole),
        };
    }

    private SqlValues ResolveFormat(InvocationExpressionSyntax append, SemanticModel model, SqlFrame frame)
    {
        var arguments = append.ArgumentList.Arguments;
        var operation = model.GetOperation(append) as IInvocationOperation;
        var position = operation?.Arguments.FirstOrDefault(argument => argument.Parameter?.Name == "format")?.Syntax is ArgumentSyntax formatArgument ? arguments.IndexOf(formatArgument) : -1;
        var format = position < 0 ? null : resolver.ResolveText(arguments[position].Expression, model, frame);
        var items = arguments.Skip(position + 1).Select(argument => resolver.ResolvePiece(argument.Expression, model, frame)).ToList();

        return format is null ? SqlValues.Of(SqlTextResolver.Hole) : SqlValues.Union(format.Texts.Select(text => ApplyFormat(text, items))) ?? SqlValues.Of(SqlTextResolver.Hole);
    }
}
