using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>讀測試方法和類別上的標籤：xUnit 的 Trait、NUnit 的 Category 與 Property、MSTest 的 TestCategory 與 TestProperty，以及繼承它們的自訂標籤。</summary>
public static class TestTags
{
    private static readonly HashSet<string> PairMarks = new(StringComparer.Ordinal)
    {
        "Xunit.TraitAttribute",
        "NUnit.Framework.PropertyAttribute",
        "Microsoft.VisualStudio.TestTools.UnitTesting.TestPropertyAttribute",
        "TUnit.Core.PropertyAttribute",
    };

    private static readonly HashSet<string> CategoryMarks = new(StringComparer.Ordinal)
    {
        "NUnit.Framework.CategoryAttribute",
        "Microsoft.VisualStudio.TestTools.UnitTesting.TestCategoryBaseAttribute",
        "TUnit.Core.CategoryAttribute",
    };

    public static IReadOnlyList<TestTagEntry> ListTags(IMethodSymbol method)
    {
        return ListTypes(method.ContainingType)
            .SelectMany(type => type.GetAttributes())
            .Concat(method.GetAttributes())
            .Select(FindTag)
            .OfType<TestTagEntry>()
            .Distinct()
            .ToList();
    }

    private static TestTagEntry? FindTag(AttributeData attribute)
    {
        var texts = attribute.ConstructorArguments.Where(argument => argument.Kind == TypedConstantKind.Primitive).Select(argument => argument.Value?.ToString() ?? string.Empty).ToList();

        if (texts.Count == 2 && TestAttributes.HasMark(attribute, PairMarks))
        {
            return new TestTagEntry(texts[0], texts[1]);
        }

        if (texts.Count == 1 && TestAttributes.HasMark(attribute, CategoryMarks))
        {
            return new TestTagEntry("Category", texts[0]);
        }

        return texts.Count == 1 && IsCustomTrait(attribute) ? new TestTagEntry(ReadMarkName(attribute), texts[0]) : null;
    }

    private static bool IsCustomTrait(AttributeData attribute)
    {
        return attribute.AttributeClass?.AllInterfaces.Any(contract => contract.Name == "ITraitAttribute") == true || TestAttributes.HasMark(attribute, PairMarks);
    }

    private static string ReadMarkName(AttributeData attribute)
    {
        var name = attribute.AttributeClass?.Name ?? string.Empty;

        return name.EndsWith("Attribute", StringComparison.Ordinal) ? name[..^"Attribute".Length] : name;
    }

    private static IEnumerable<INamedTypeSymbol> ListTypes(INamedTypeSymbol type)
    {
        for (var current = type; current is not null && current.SpecialType != SpecialType.System_Object; current = current.BaseType)
        {
            yield return current;
        }
    }
}
