using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using SymbolKind = Digua.Extractor.CSharp.Snapshot.SymbolKind;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>具體類別繼承來、會呼叫它覆寫成員的樣板方法，在這個類別上另記一個成員，裡面的 this 呼叫接到這個類別的覆寫。</summary>
public static class InheritedTemplates
{
    public static void CollectTemplates(INamedTypeSymbol type, SourceContext context)
    {
        if (!ConcreteTypes.IsConcrete(type))
        {
            return;
        }

        foreach (var inherited in context.Dispatch.ListTemplates(type))
        {
            RecordTemplate(type, inherited, context);
        }
    }

    private static void RecordTemplate(INamedTypeSymbol type, IMethodSymbol inherited, SourceContext context)
    {
        var declaration = inherited.OriginalDefinition.DeclaringSyntaxReferences.FirstOrDefault()?.GetSyntax();
        var model = declaration is null ? null : context.Dispatch.FindModel(declaration.SyntaxTree);

        if (declaration is null || model is null)
        {
            return;
        }

        var id = DispatchMembers.CreateSpecializedId(type, inherited);
        var relativePath = ConcreteTypes.CreateRelativePath(context.Dispatch.RepositoryRoot, declaration.SyntaxTree.FilePath);
        var lineSpan = declaration.GetLocation().GetLineSpan();
        var location = new SourceLocation(relativePath, lineSpan.StartLinePosition.Line + 1, lineSpan.EndLinePosition.Line + 1);
        var name = $"{TypeDeclarations.DescribeOwner(type)}.{inherited.Name}";

        context.Builder.AddSymbol(new SymbolEntry(id, SymbolKind.Method, name, location, BodyHasher.ComputeHash(declaration), null, SymbolDocs.CreateMemberDoc(inherited, declaration)));
        ReferenceCollector.CollectReferences(id, declaration, context with { Model = model, RelativePath = relativePath, ThisType = type });
    }
}
