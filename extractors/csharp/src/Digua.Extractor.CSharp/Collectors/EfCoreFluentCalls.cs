using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>讀 EntityTypeBuilder 上的 fluent 設定：HasKey、HasIndex、Property、HasOne／HasMany 加 HasForeignKey、ToTable 的 ExcludeFromMigrations。</summary>
public static class EfCoreFluentCalls
{
    private const string EntityTypeBuilderName = "EntityTypeBuilder";

    public static INamedTypeSymbol? FindConfiguredEntity(InvocationExpressionSyntax invocation, SemanticModel model)
    {
        var receiver = (invocation.Expression as MemberAccessExpressionSyntax)?.Expression;
        var receiverType = receiver is null ? null : model.GetTypeInfo(receiver).Type;

        return receiverType is INamedTypeSymbol { Name: EntityTypeBuilderName, TypeArguments.Length: 1 } builder ? builder.TypeArguments[0] as INamedTypeSymbol : null;
    }

    public static void ReadCall(InvocationExpressionSyntax invocation, EfCoreEntityMapping mapping, Func<INamedTypeSymbol, EfCoreEntityMapping> findMapping, SemanticModel model)
    {
        var chain = ListChain(invocation);

        switch (ResolverLambdas.ReadInvokedName(invocation))
        {
            case "HasKey":
                mapping.KeyProperties = ReadPropertyNames(invocation, model);
                break;
            case "HasIndex":
                mapping.Indexes.Add(ReadIndex(invocation, chain, model));
                break;
            case "Property":
                ReadProperty(invocation, chain, mapping, model);
                break;
            case "HasOne" or "HasMany":
                ReadRelationship(invocation, chain, mapping, findMapping, model);
                break;
            case "ToTable":
                mapping.IsExcludedFromMigrations |= invocation.DescendantNodes().OfType<InvocationExpressionSyntax>().Any(call => ResolverLambdas.ReadInvokedName(call) == "ExcludeFromMigrations");
                break;
        }
    }

    private static EfCoreIndex ReadIndex(InvocationExpressionSyntax invocation, IReadOnlyList<InvocationExpressionSyntax> chain, SemanticModel model)
    {
        var uniqueCall = FindChainCall(chain, "IsUnique");
        var isUnique = uniqueCall is not null && ReadFlag(uniqueCall, model);
        var nameCall = FindChainCall(chain, "HasDatabaseName") ?? FindChainCall(chain, "HasName");

        return new EfCoreIndex(ReadPropertyNames(invocation, model), isUnique, nameCall is null ? null : ReadConstantText(nameCall, 0, model));
    }

    private static void ReadProperty(InvocationExpressionSyntax invocation, IReadOnlyList<InvocationExpressionSyntax> chain, EfCoreEntityMapping mapping, SemanticModel model)
    {
        var propertyName = ReadPropertyNames(invocation, model).FirstOrDefault();

        if (propertyName is null)
        {
            return;
        }

        foreach (var call in chain.Skip(1))
        {
            ReadPropertySetting(call, propertyName, mapping, model);
        }
    }

    private static void ReadPropertySetting(InvocationExpressionSyntax call, string propertyName, EfCoreEntityMapping mapping, SemanticModel model)
    {
        var firstText = ReadConstantText(call, 0, model);

        switch (ResolverLambdas.ReadInvokedName(call))
        {
            case "HasColumnName" when firstText is not null:
                mapping.ColumnNamesByProperty[propertyName] = firstText;
                break;
            case "HasColumnType" when firstText is not null:
                mapping.ColumnTypesByProperty[propertyName] = firstText;
                break;
            case "HasPrecision":
                mapping.ColumnTypesByProperty[propertyName] = $"decimal({string.Join(",", ListConstantArguments(call, model))})";
                break;
            case "IsRequired":
                mapping.RequiredByProperty[propertyName] = ReadFlag(call, model);
                break;
        }
    }

    private static void ReadRelationship(InvocationExpressionSyntax invocation, IReadOnlyList<InvocationExpressionSyntax> chain, EfCoreEntityMapping mapping, Func<INamedTypeSymbol, EfCoreEntityMapping> findMapping, SemanticModel model)
    {
        var related = (model.GetSymbolInfo(invocation).Symbol as IMethodSymbol)?.TypeArguments.FirstOrDefault() as INamedTypeSymbol;
        var foreignKeyCall = FindChainCall(chain, "HasForeignKey");

        if (related is null || foreignKeyCall is null)
        {
            return;
        }

        var isCollection = ResolverLambdas.ReadInvokedName(invocation) == "HasMany";
        var dependent = isCollection ? related : mapping.Entity;
        var principal = isCollection ? mapping.Entity : related;
        var relationship = new EfCoreRelationship(dependent, ReadPropertyNames(foreignKeyCall, model), principal);

        findMapping(dependent).Relationships.Add(relationship);
        findMapping(principal);
    }

    private static List<InvocationExpressionSyntax> ListChain(InvocationExpressionSyntax start)
    {
        var chain = new List<InvocationExpressionSyntax> { start };

        for (var current = start; current.Parent is MemberAccessExpressionSyntax { Parent: InvocationExpressionSyntax next }; current = next)
        {
            chain.Add(next);
        }

        return chain;
    }

    private static InvocationExpressionSyntax? FindChainCall(IReadOnlyList<InvocationExpressionSyntax> chain, string methodName)
    {
        return chain.Skip(1).FirstOrDefault(call => ResolverLambdas.ReadInvokedName(call) == methodName);
    }

    private static IReadOnlyList<string> ReadPropertyNames(InvocationExpressionSyntax invocation, SemanticModel model)
    {
        return invocation.ArgumentList.Arguments.SelectMany(argument => ReadArgumentPropertyNames(argument.Expression, model)).ToList();
    }

    private static IEnumerable<string> ReadArgumentPropertyNames(ExpressionSyntax argument, SemanticModel model)
    {
        return argument switch
        {
            SimpleLambdaExpressionSyntax { Body: MemberAccessExpressionSyntax memberAccess } => [memberAccess.Name.Identifier.ValueText],
            SimpleLambdaExpressionSyntax { Body: AnonymousObjectCreationExpressionSyntax anonymous } => anonymous.Initializers.Select(initializer => ReadInitializerName(initializer)).OfType<string>(),
            _ => model.GetConstantValue(argument).Value is string propertyName ? [propertyName] : [],
        };
    }

    private static string? ReadInitializerName(AnonymousObjectMemberDeclaratorSyntax initializer)
    {
        return initializer.Expression is MemberAccessExpressionSyntax memberAccess ? memberAccess.Name.Identifier.ValueText : null;
    }

    private static bool ReadFlag(InvocationExpressionSyntax call, SemanticModel model)
    {
        var flagArgument = call.ArgumentList.Arguments.FirstOrDefault()?.Expression;

        return flagArgument is null || model.GetConstantValue(flagArgument).Value is true;
    }

    private static string? ReadConstantText(InvocationExpressionSyntax call, int position, SemanticModel model)
    {
        var arguments = call.ArgumentList.Arguments;

        return arguments.Count > position ? model.GetConstantValue(arguments[position].Expression).Value as string : null;
    }

    private static IEnumerable<string> ListConstantArguments(InvocationExpressionSyntax call, SemanticModel model)
    {
        return call.ArgumentList.Arguments
            .Select(argument => model.GetConstantValue(argument.Expression).Value)
            .OfType<object>()
            .Select(value => Convert.ToString(value, System.Globalization.CultureInfo.InvariantCulture) ?? string.Empty);
    }
}
