using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>HotChocolate schema 裡每個物件型別的欄位回傳什麼型別：resolver 看回傳型別或 Type&lt;T&gt;()，一般屬性看屬性型別。</summary>
public static class GraphqlFieldTypes
{
    private const string UnknownTypeName = "Object";

    private static readonly HashSet<string> ObjectAttributeNames = new(StringComparer.Ordinal) { "ObjectTypeAttribute", "ExtendObjectTypeAttribute" };

    public static IReadOnlyList<GraphqlFieldEntry> Collect(IEnumerable<Compilation> compilations)
    {
        return compilations
            .SelectMany(CollectCompilation)
            .DistinctBy(field => (field.Owner, field.Name))
            .OrderBy(field => field.Owner, StringComparer.Ordinal)
            .ThenBy(field => field.Name, StringComparer.Ordinal)
            .ToList();
    }

    private static IReadOnlyList<GraphqlFieldEntry> CollectCompilation(Compilation compilation)
    {
        var roots = HotChocolateRoots.Collect(compilation);
        var types = ListSourceTypes(compilation);
        var namer = new GraphqlTypeNamer(roots, compilation, MapRuntimeNames(types, roots, compilation));
        var collection = new FieldCollection(namer);

        foreach (var type in types)
        {
            AddTypeFields(type, collection, roots, compilation);
        }

        collection.AddPendingProperties();

        return collection.Fields;
    }

    private static List<INamedTypeSymbol> ListSourceTypes(Compilation compilation)
    {
        return compilation.SyntaxTrees
            .SelectMany(tree => ListDeclaredTypes(tree, compilation.GetSemanticModel(tree)))
            .Distinct<INamedTypeSymbol>(SymbolEqualityComparer.Default)
            .ToList();
    }

    private static IEnumerable<INamedTypeSymbol> ListDeclaredTypes(SyntaxTree tree, SemanticModel model)
    {
        return tree.GetRoot()
            .DescendantNodes()
            .OfType<TypeDeclarationSyntax>()
            .Select(declaration => model.GetDeclaredSymbol(declaration))
            .OfType<INamedTypeSymbol>();
    }

    private static Dictionary<ITypeSymbol, string> MapRuntimeNames(IEnumerable<INamedTypeSymbol> types, HotChocolateRoots roots, Compilation compilation)
    {
        var namesByRuntimeType = new Dictionary<ITypeSymbol, string>(SymbolEqualityComparer.Default);

        foreach (var type in types)
        {
            var runtimeType = HotChocolateResolvers.FindDescriptorBase(type)?.TypeArguments.FirstOrDefault();
            var typeName = runtimeType is null ? null : HotChocolateResolvers.FindCodeFirstTypeName(type, roots, compilation);

            if (runtimeType is not null && typeName is not null)
            {
                namesByRuntimeType.TryAdd(runtimeType.OriginalDefinition, typeName);
            }
        }

        return namesByRuntimeType;
    }

    private static void AddTypeFields(INamedTypeSymbol type, FieldCollection collection, HotChocolateRoots roots, Compilation compilation)
    {
        var annotatedName = HotChocolateResolvers.FindObjectTypeName(type, roots);
        var ownerName = annotatedName ?? (HotChocolateResolvers.FindDescriptorBase(type) is null ? null : HotChocolateResolvers.FindCodeFirstTypeName(type, roots, compilation));

        if (ownerName is null)
        {
            return;
        }

        if (annotatedName is not null)
        {
            AddMethodFields(type, ownerName, collection);
        }

        collection.AddRuntimeType(FindRuntimeType(type));
        AddDescriptorFields(type, ownerName, collection, compilation);
    }

    private static void AddMethodFields(INamedTypeSymbol type, string ownerName, FieldCollection collection)
    {
        var fieldMethods = type.GetMembers()
            .OfType<IMethodSymbol>()
            .Where(method => method.MethodKind == MethodKind.Ordinary && method.DeclaredAccessibility == Accessibility.Public)
            .Where(method => !HotChocolateResolvers.HasAttribute(method, "GraphQLIgnoreAttribute"));

        foreach (var method in fieldMethods)
        {
            collection.Add(ownerName, HotChocolateResolvers.GetFieldName(method), method.ReturnType);
        }
    }

    private static ITypeSymbol? FindRuntimeType(INamedTypeSymbol type)
    {
        var attributedType = type.GetAttributes()
            .Where(attribute => ObjectAttributeNames.Contains(attribute.AttributeClass?.Name ?? string.Empty))
            .Select(FindAttributeRuntimeType)
            .FirstOrDefault(runtimeType => runtimeType is not null);

        return attributedType ?? HotChocolateResolvers.FindDescriptorBase(type)?.TypeArguments.FirstOrDefault();
    }

    private static ITypeSymbol? FindAttributeRuntimeType(AttributeData attribute)
    {
        var typeArgument = attribute.AttributeClass?.TypeArguments.FirstOrDefault();
        var constructorArgument = attribute.ConstructorArguments.FirstOrDefault(argument => argument.Kind == TypedConstantKind.Type);

        return typeArgument ?? constructorArgument.Value as ITypeSymbol;
    }

    private static void AddDescriptorFields(INamedTypeSymbol type, string ownerName, FieldCollection collection, Compilation compilation)
    {
        foreach (var reference in type.DeclaringSyntaxReferences)
        {
            var model = compilation.GetSemanticModel(reference.SyntaxTree);
            var fieldCalls = reference.GetSyntax().DescendantNodes().OfType<InvocationExpressionSyntax>().Where(IsDescriptorFieldCall);

            foreach (var fieldCall in fieldCalls)
            {
                AddDescriptorField(ownerName, fieldCall, model, collection);
            }
        }
    }

    private static bool IsDescriptorFieldCall(InvocationExpressionSyntax call)
    {
        var isFieldOnDescriptor = call.Expression is MemberAccessExpressionSyntax { Name.Identifier.ValueText: "Field", Expression: IdentifierNameSyntax };

        return isFieldOnDescriptor && call.ArgumentList.Arguments.Count == 1;
    }

    private static void AddDescriptorField(string ownerName, InvocationExpressionSyntax fieldCall, SemanticModel model, FieldCollection collection)
    {
        var argument = fieldCall.ArgumentList.Arguments[0].Expression;
        var fieldName = ResolverLambdas.ReadNameArgument(argument);
        var chainCalls = ListChainCalls(fieldCall).ToList();
        var fieldType = FindDeclaredType(chainCalls, model) ?? FindPropertyType(argument, model) ?? FindResolveWithType(chainCalls, model);

        if (fieldName is not null && fieldType is not null)
        {
            collection.Add(ownerName, fieldName, fieldType);
        }
    }

    private static IEnumerable<InvocationExpressionSyntax> ListChainCalls(InvocationExpressionSyntax fieldCall)
    {
        SyntaxNode current = fieldCall;

        while (current.Parent is MemberAccessExpressionSyntax { Parent: InvocationExpressionSyntax outerCall })
        {
            yield return outerCall;
            current = outerCall;
        }
    }

    private static ITypeSymbol? FindDeclaredType(IEnumerable<InvocationExpressionSyntax> chainCalls, SemanticModel model)
    {
        var typeArgument = chainCalls
            .Select(call => (call.Expression as MemberAccessExpressionSyntax)?.Name)
            .OfType<GenericNameSyntax>()
            .Where(name => name.Identifier.ValueText == "Type" && name.TypeArgumentList.Arguments.Count == 1)
            .Select(name => name.TypeArgumentList.Arguments[0])
            .FirstOrDefault();

        return typeArgument is null ? null : model.GetTypeInfo(typeArgument).Type;
    }

    private static ITypeSymbol? FindPropertyType(ExpressionSyntax argument, SemanticModel model)
    {
        var body = (argument as SimpleLambdaExpressionSyntax)?.Body as MemberAccessExpressionSyntax;

        return body is null ? null : (model.GetSymbolInfo(body).Symbol as IPropertySymbol)?.Type;
    }

    private static ITypeSymbol? FindResolveWithType(IEnumerable<InvocationExpressionSyntax> chainCalls, SemanticModel model)
    {
        var resolverBody = chainCalls
            .Where(call => ResolverLambdas.ReadInvokedName(call) == "ResolveWith")
            .Select(call => (call.ArgumentList.Arguments.FirstOrDefault()?.Expression as LambdaExpressionSyntax)?.Body)
            .OfType<InvocationExpressionSyntax>()
            .FirstOrDefault();

        return resolverBody is null ? null : (model.GetSymbolInfo(resolverBody).Symbol as IMethodSymbol)?.ReturnType;
    }

    private sealed class FieldCollection(GraphqlTypeNamer namer)
    {
        private readonly Queue<INamedTypeSymbol> pendingTypes = new();
        private readonly HashSet<ITypeSymbol> seenTypes = new(SymbolEqualityComparer.Default);

        public List<GraphqlFieldEntry> Fields { get; } = [];

        public void Add(string ownerName, string fieldName, ITypeSymbol fieldType)
        {
            var returns = namer.GetGraphqlName(fieldType);

            if (returns != UnknownTypeName)
            {
                Fields.Add(new GraphqlFieldEntry(ownerName, fieldName, returns));
                AddRuntimeType(GraphqlTypeNamer.Unwrap(fieldType));
            }
        }

        public void AddRuntimeType(ITypeSymbol? type)
        {
            var isSourceObject = type is INamedTypeSymbol { TypeKind: TypeKind.Class or TypeKind.Struct or TypeKind.Interface } named
                && named.Locations.Any(location => location.IsInSource)
                && !GraphqlTypeNamer.IsSchemaTypeClass(named);

            if (isSourceObject && seenTypes.Add(type!.OriginalDefinition))
            {
                pendingTypes.Enqueue((INamedTypeSymbol)type.OriginalDefinition);
            }
        }

        public void AddPendingProperties()
        {
            while (pendingTypes.TryDequeue(out var type))
            {
                AddProperties(type);
            }
        }

        private void AddProperties(INamedTypeSymbol type)
        {
            var ownerName = namer.GetGraphqlName(type);
            var properties = ListBaseTypes(type)
                .SelectMany(current => current.GetMembers().OfType<IPropertySymbol>())
                .Where(property => property is { IsStatic: false, IsIndexer: false, DeclaredAccessibility: Accessibility.Public })
                .Where(property => !HotChocolateResolvers.HasAttribute(property, "GraphQLIgnoreAttribute"));

            foreach (var property in properties)
            {
                var fieldName = HotChocolateResolvers.FindGraphQlName(property) ?? char.ToLowerInvariant(property.Name[0]) + property.Name[1..];

                Add(ownerName, fieldName, property.Type);
            }
        }

        private static IEnumerable<INamedTypeSymbol> ListBaseTypes(INamedTypeSymbol type)
        {
            for (INamedTypeSymbol? current = type; current is not null && current.Locations.Any(location => location.IsInSource); current = current.BaseType)
            {
                yield return current;
            }
        }
    }
}
