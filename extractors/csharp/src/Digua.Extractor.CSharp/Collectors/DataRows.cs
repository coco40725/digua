using System.Globalization;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>測試方法的每一組資料列（xUnit InlineData、NUnit TestCase、MSTest DataRow）：參數對到的值，和寫在規則名稱後面的括號。</summary>
public static class DataRows
{
    private static readonly HashSet<string> RowAttributes = new(StringComparer.Ordinal) { "InlineDataAttribute", "TestCaseAttribute", "DataRowAttribute" };

    public static IReadOnlyList<(IReadOnlyDictionary<IParameterSymbol, string> Bindings, string Suffix)> List(ISymbol member)
    {
        IReadOnlyDictionary<IParameterSymbol, string> noBindings = new Dictionary<IParameterSymbol, string>(SymbolEqualityComparer.Default);

        if (member is not IMethodSymbol { Parameters.Length: > 0 } method)
        {
            return [(noBindings, string.Empty)];
        }

        var rows = method.GetAttributes()
            .Where(attribute => RowAttributes.Contains(attribute.AttributeClass?.Name ?? string.Empty))
            .Select(attribute => ListValues(attribute.ConstructorArguments))
            .Where(values => values.Count == method.Parameters.Length)
            .Select(values => Bind(method.Parameters, values))
            .ToList();

        return rows.Count == 0 ? [(noBindings, string.Empty)] : rows;
    }

    private static IReadOnlyList<string> ListValues(IEnumerable<TypedConstant> arguments)
    {
        return arguments
            .SelectMany(argument => argument.Kind == TypedConstantKind.Array ? argument.Values : [argument])
            .Select(argument => Convert.ToString(argument.Value, CultureInfo.InvariantCulture) ?? string.Empty)
            .ToList();
    }

    private static (IReadOnlyDictionary<IParameterSymbol, string> Bindings, string Suffix) Bind(IReadOnlyList<IParameterSymbol> parameters, IReadOnlyList<string> values)
    {
        var bindings = parameters.Zip(values).ToDictionary<(IParameterSymbol First, string Second), IParameterSymbol, string>(pair => pair.First, pair => pair.Second, SymbolEqualityComparer.Default);

        return (bindings, $"({string.Join(", ", values)})");
    }
}
