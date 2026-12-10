using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>記下每個具名型別宣告在哪個檔案、第幾行；extension 區塊沒有名字，算在包住它的 static class 裡。</summary>
public static class TypeDeclarations
{
    private const string ExtensionKeyword = "extension";

    public static void CollectDeclaration(MemberDeclarationSyntax declaration, SourceContext context)
    {
        if (context.Model.GetDeclaredSymbol(declaration) is not INamedTypeSymbol type || IsExtensionBlock(type))
        {
            return;
        }

        var lineSpan = declaration.GetLocation().GetLineSpan();
        var location = new SourceLocation(context.RelativePath, lineSpan.StartLinePosition.Line + 1, lineSpan.EndLinePosition.Line + 1);

        context.Builder.AddTypeDeclaration(new TypeDeclarationEntry(SymbolIds.CreateId(type), ClassifyType(type), type.Name, location));
    }

    public static string DescribeOwner(INamedTypeSymbol type)
    {
        var receiver = FindExtensionReceiver(type);

        return receiver is null ? type.Name : $"{type.ContainingType?.Name}.{ExtensionKeyword}({receiver})";
    }

    private static bool IsExtensionBlock(INamedTypeSymbol type) => FindExtensionReceiver(type) is not null;

    private static string? FindExtensionReceiver(INamedTypeSymbol type)
    {
        if (type.Name.Length != 0 || type.ContainingType is null)
        {
            return null;
        }

        var declaration = type.DeclaringSyntaxReferences.FirstOrDefault()?.GetSyntax() as TypeDeclarationSyntax;

        return declaration?.ParameterList?.Parameters.FirstOrDefault()?.Type?.ToString() ?? string.Empty;
    }

    private static TypeDeclarationKind ClassifyType(INamedTypeSymbol type)
    {
        return type.TypeKind switch
        {
            TypeKind.Interface => TypeDeclarationKind.Interface,
            TypeKind.Enum => TypeDeclarationKind.Enum,
            TypeKind.Delegate => TypeDeclarationKind.Delegate,
            _ when type.IsRecord => TypeDeclarationKind.Record,
            TypeKind.Struct => TypeDeclarationKind.Struct,
            _ => TypeDeclarationKind.Class,
        };
    }
}
