using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>string.Join 串起來的 SQL：分隔字串加上集合裡的每一段；Select 的來源還原不出來時，樣板只取一份。</summary>
public sealed class SqlJoinParts(SqlTextResolver resolver)
{
    public SqlValues? ResolveJoin(IInvocationOperation operation, SemanticModel model, SqlFrame frame)
    {
        if (operation.Arguments is not [var separatorArgument, var partsArgument])
        {
            return null;
        }

        var separator = ReadSeparator(separatorArgument.Value, model, frame);
        var parts = resolver.Collections.ListElements(partsArgument.Value, model, frame);

        return separator is null || parts is null ? null : SqlValues.Join(separator, parts);
    }

    private SqlValues? ReadSeparator(IOperation separator, SemanticModel model, SqlFrame frame)
    {
        return separator.ConstantValue.Value switch
        {
            char character => SqlValues.Of(character.ToString()),
            string text => SqlValues.Of(text),
            _ => separator.Syntax is ExpressionSyntax expression ? resolver.ResolveText(expression, model, frame) : null,
        };
    }
}
